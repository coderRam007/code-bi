import express from 'express'
import { observe, serveMetrics } from './monitor.mjs'
import { access } from './access.mjs'
import { PrismaClient } from '@prisma/client'
import { execFileSync } from 'node:child_process'
import { orders } from './seed.mjs'

const testing = process.argv.includes('--test-db')
const container = process.env.CODE_BI_CONTAINER === '1'
if (container && !process.env.DATABASE_URL) throw Error('DATABASE_URL required')
const pg = container
  ? null
  : await (await import('./local.mjs')).startLocal(testing)
const db = new PrismaClient()
async function stop() {
  await db.$disconnect()
  await pg?.stop()
}
try {
  execFileSync(
    process.execPath,
    ['node_modules/prisma/build/index.js', 'migrate', 'deploy'],
    { stdio: 'inherit' },
  )
  if (!(await db.order.count())) await db.order.createMany({ data: orders })
} catch (error) {
  await stop()
  throw error
}

const app = express()
app.disable('x-powered-by')
app.use(observe)
const exporter = container ? serveMetrics() : null
app.get('/ready', async (req, res) => {
  await db.$queryRawUnsafe('SELECT 1')
  res.sendStatus(200)
})
access(app, db)
if (container) app.use(express.static('dist'))
const day = 86400000
const dateLabel = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
}).format
function metrics(rows) {
  const sales = rows.reduce((a, r) => a + r.sales, 0)
  return [
    sales,
    rows.reduce((a, r) => a + r.profit, 0),
    rows.length,
    sales / (rows.length || 1),
  ]
}
app.get('/api/health', async (req, res) => {
  res.json({ orders: await db.order.count() })
})
app.get('/api/dashboard', async (req, res) => {
  const days = Number(req.query.days ?? 30)
  const region = req.query.region
  if (!['sample', 'imports'].includes(req.query.source ?? 'sample'))
    return res.status(400).json({ error: 'Invalid data source' })
  if (
    ![7, 30, 90].includes(days) ||
    (region !== undefined &&
      !['North', 'South', 'East', 'West'].includes(region))
  )
    return res.status(400).json({ error: 'Invalid period or region' })
  const batchId = req.query.source === 'imports' ? { not: null } : null
  const latest = await db.order.findFirst({
    where: { batchId },
    orderBy: { placedAt: 'desc' },
  })
  if (!latest) return res.json({ empty: true })
  const start = latest.placedAt.getTime() - (days - 1) * day
  const records = await db.order.findMany({
    where: {
      batchId,
      region,
      placedAt: { gte: new Date(start - days * day), lte: latest.placedAt },
    },
    orderBy: [{ placedAt: 'desc' }, { id: 'desc' }],
  })
  const current = records.filter((r) => r.placedAt >= start)
  const previous = metrics(records.filter((r) => r.placedAt < start))
  const grouped = Map.groupBy(current, (r) => r.placedAt.getTime())
  const series = Array.from({ length: days }, (_, i) => {
    const time = start + i * day
    return { date: dateLabel(time), values: metrics(grouped.get(time) ?? []) }
  })
  const rows = current.map(({ placedAt, ...r }) => ({
    ...r,
    date: placedAt.toISOString().slice(0, 10),
  }))
  res.json({
    rows,
    series,
    previous,
    values: metrics(rows),
    range: [new Date(start), latest.placedAt]
      .map((d) => d.toISOString().slice(0, 10))
      .join(' – '),
  })
})
app.use((err, req, res, next) => {
  if (err.status === 413)
    return res.status(413).json({ error: 'File exceeds 2 MB.' })
  if (err.status === 400)
    return res.status(400).json({ error: 'Invalid request body' })
  console.error(
    JSON.stringify({
      level: 'error',
      id: res.getHeader('X-Request-ID'),
      type: err.name,
    }),
  )
  res.status(503).json({ error: 'Database unavailable' })
})
const server = app.listen(
  testing ? 4175 : 4174,
  container ? '0.0.0.0' : '127.0.0.1',
  () => console.log('API ready'),
)
for (const signal of ['SIGINT', 'SIGTERM'])
  process.once(signal, () => {
    exporter?.close()
    server.close(stop)
  })
