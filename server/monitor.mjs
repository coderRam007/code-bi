import { createServer } from 'node:http'
import { randomUUID } from 'node:crypto'
import { collectDefaultMetrics, Histogram, register } from 'prom-client'

const endpoints = new Set(
  ['health', 'dashboard', 'imports', 'login', 'register', 'logout', 'me'].map(
    (s) => '/api/' + s,
  ),
)
endpoints.add('/ready')
const duration = new Histogram({
  name: 'codebi_http_seconds',
  help: 'Completed HTTP requests by endpoint',
  labelNames: ['route', 'status'],
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
})
export function observe(req, res, next) {
  const route = endpoints.has(req.path) ? req.path : 'other'
  const id = randomUUID()
  const start = performance.now()
  res.set('X-Request-ID', id)
  res.once('finish', () => {
    const ms = performance.now() - start
    const status = res.statusCode
    duration.observe({ route, status: String(status) }, ms / 1000)
    if (route !== '/ready' || status >= 400)
      console.log(
        JSON.stringify({
          time: new Date(),
          level: status >= 500 ? 'error' : status >= 400 ? 'warn' : 'info',
          id,
          route,
          method: req.method,
          status,
          ms: Math.round(ms * 100) / 100,
        }),
      )
  })
  next()
}

export function serveMetrics() {
  collectDefaultMetrics()
  return createServer(async (req, res) => {
    if (req.url !== '/metrics' || req.method !== 'GET')
      return res.writeHead(404).end()
    try {
      res.setHeader('Content-Type', register.contentType)
      res.end(await register.metrics())
    } catch {
      res.writeHead(503).end()
    }
  }).listen(9464, '0.0.0.0')
}
