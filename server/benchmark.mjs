import assert from 'node:assert/strict'
export async function benchmark(base, cookie) {
  for (const days of [7, 30, 90]) {
    const timings = []
    async function request() {
      const start = performance.now()
      const response = await fetch(base + 'dashboard?days=' + days, {
        headers: { cookie },
        signal: AbortSignal.timeout(15000),
      })
      assert.equal(response.status, 200)
      assert.equal((await response.json()).series.length, days)
      return performance.now() - start
    }
    for (let i = 0; i < 4; i++) await request()
    const start = performance.now()
    await Promise.all(
      Array.from({ length: 4 }, async () => {
        for (let i = 0; i < 10; i++) timings.push(await request())
      }),
    )
    const elapsed = performance.now() - start
    timings.sort((a, b) => a - b)
    const percentile = (p) =>
      Number(timings[Math.ceil(timings.length * p) - 1].toFixed(1))
    console.log(
      JSON.stringify({
        days,
        requests: timings.length,
        clients: 4,
        p50ms: percentile(0.5),
        p95ms: percentile(0.95),
        rps: Number(((timings.length * 1000) / elapsed).toFixed(1)),
      }),
    )
  }
}
