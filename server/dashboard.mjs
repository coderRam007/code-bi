export const day = 86400000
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

export function dashboard(records, start, days, end) {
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
  return {
    rows,
    series,
    previous,
    values: metrics(rows),
    range: [new Date(start), end]
      .map((d) => d.toISOString().slice(0, 10))
      .join(' – '),
  }
}
