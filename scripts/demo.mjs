import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { dashboard, day } from '../server/dashboard.mjs'
import { orders, regions } from '../server/seed.mjs'

const end = orders[0].placedAt
await mkdir('dist-demo/sample', { recursive: true })
for (const days of [7, 30, 90]) {
  const start = end.getTime() - (days - 1) * day
  for (const region of ['all', ...regions]) {
    const records = orders.filter(
      (r) =>
        r.placedAt >= start - days * day &&
        (region === 'all' || r.region === region),
    )
    const data = dashboard(records, start, days, end)
    assert.equal(data.series.length, days)
    assert.equal(data.values[2], data.rows.length)
    if (days === 30 && region === 'all') assert.equal(data.values[0], 178559)
    if (days === 7 && region === 'North') assert.equal(data.values[0], 12194)
    await writeFile(
      'dist-demo/sample/' + days + '-' + region + '.json',
      JSON.stringify(data),
    )
  }
}
