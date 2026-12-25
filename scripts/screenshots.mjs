import { chromium } from 'playwright-core'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'

// Run only on the disposable Compose instance after server/check.mjs.
assert.ok(
  process.env.BI_TEST_PASSWORD &&
    process.env.COMPOSE_PROJECT_NAME?.startsWith('codebi-review-'),
)
const browser = await chromium.launch({ channel: 'msedge', headless: true })
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 960 },
    locale: 'en-US',
  })
  await mkdir('docs/images', { recursive: true })
  await page.goto('http://127.0.0.1:4175/')
  await page.getByLabel('Email').fill('admin@example.test')
  await page.getByLabel('Password').fill(process.env.BI_TEST_PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  const snapshot = async (name) => {
    await page.locator('.recharts-area-curve').first().waitFor()
    await page.waitForTimeout(1800)
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    )
    await page.screenshot({
      path: 'docs/images/' + name + '.png',
      animations: 'disabled',
    })
  }
  await page.getByText('$178,559', { exact: true }).first().waitFor()
  await snapshot('overview')
  await page.getByLabel('Toggle theme').click()
  await page.getByLabel('Region').selectOption('North')
  await page.getByLabel('Period').selectOption('7')
  await page.getByText('$12,194', { exact: true }).first().waitFor()
  await page.getByLabel('Trend metric').selectOption('1')
  await page.getByText('Net profit trend', { exact: true }).waitFor()
  await snapshot('north')
  await page.setViewportSize({ width: 390, height: 844 })
  await snapshot('mobile')
  console.log('Desktop and mobile screenshot checks passed')
} finally {
  await browser.close()
}
