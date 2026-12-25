import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { randomUUID, createHash } from 'node:crypto'
import { zipSync, strToU8 } from 'fflate'
const base = 'http://127.0.0.1:4175/api/'
const password =
  process.env.BI_TEST_PASSWORD ||
  createHash('sha256')
    .update('test:' + readFileSync('.local/db-password'))
    .digest('hex')
let cookie = ''
async function post(path, body = '', type = 'application/json') {
  return fetch(base + path, {
    method: 'POST',
    headers: { cookie, 'X-Code-BI': '1', 'Content-Type': type },
    body,
  })
}
async function account(email) {
  const payload = JSON.stringify({ email, password })
  const created = await post('register', payload)
  assert.ok([200, 409].includes(created.status))
  const login = await post('login', payload)
  assert.equal(login.status, 200)
  cookie = login.headers.get('set-cookie').split(';')[0]
  return (await login.json()).admin
}
assert.equal((await fetch(base + 'dashboard')).status, 401)
assert.equal(await account('admin@example.test'), true)
const admin = cookie
assert.equal((await post('login', '{')).status, 400)
assert.equal(
  (
    await post(
      'login',
      JSON.stringify({
        email: 'admin@example.test',
        password: 'wrong-password!',
      }),
    )
  ).status,
  401,
)
assert.equal(
  (await fetch(base + 'logout', { method: 'POST', headers: { cookie } }))
    .status,
  403,
)
assert.equal(await account('viewer@example.test'), false)
assert.equal(
  (await fetch(base + 'imports', { headers: { cookie } })).status,
  403,
)
assert.equal(
  (await fetch(base + 'dashboard', { headers: { cookie } })).status,
  200,
)
assert.equal((await post('imports')).status, 403)
assert.equal((await post('logout')).status, 204)
assert.equal((await fetch(base + 'me', { headers: { cookie } })).status, 401)
cookie = admin
async function get(path) {
  const response = await fetch(base + path, { headers: { cookie } })
  assert.equal(response.status, 200)
  return response.json()
}
const initial = (await get('health')).orders
for (const [days, region, count, sales] of [
  [30, '', 1044, 178559],
  [7, 'North', 71, 12194],
  [90, 'West'],
]) {
  const result = await get(
    'dashboard?days=' + days + (region ? '&region=' + region : ''),
  )
  assert.equal(result.series.length, days)
  assert.equal(
    result.series.reduce((sum, p) => sum + p.values[0], 0),
    result.values[0],
  )
  assert.equal(
    result.series.reduce((sum, p) => sum + p.values[2], 0),
    result.rows.length,
  )
  assert.equal(result.rows.length, result.values[2])
  assert.equal(
    result.rows.reduce((sum, r) => sum + r.sales, 0),
    result.values[0],
  )
  assert.equal(
    result.series.reduce((sum, p) => sum + p.values[1], 0),
    result.values[1],
  )
  if (region) assert.ok(result.rows.every((r) => r.region === region))
  if (count)
    assert.deepEqual([result.rows.length, result.values[0]], [count, sales])
}
for (const query of ['days=2', 'region=Unknown', 'source=unknown']) {
  assert.equal(
    (await fetch(base + 'dashboard?' + query, { headers: { cookie } })).status,
    400,
  )
}
console.log('Dashboard API checks passed')
const head = 'Order,Date,Customer,Region,Channel,Revenue USD,Profit USD'
const row = randomUUID() + ',2026-03-01,Test,North,Direct,100,30'
const upload = (body, ext = 'csv') =>
  post('imports?name=test.' + ext, body, 'application/octet-stream')
for (const bad of ['2026-02-30', 'not-a-date']) {
  assert.equal(
    (await upload(head + '\n' + row.replace('2026-03-01', bad))).status,
    400,
  )
}
assert.equal((await upload(head + '\n' + row + '\n' + row)).status, 400)
assert.equal(
  (await upload(head + '\n' + row.replace('Test', '=1+1'))).status,
  400,
)
assert.equal((await get('health')).orders, initial)
assert.equal((await upload(head + '\n' + row + '\ninvalid')).status, 400)
assert.equal((await upload(head + '\n' + row)).status, 200)
assert.equal((await upload(head + '\n' + row)).status, 400)
const xml = [head, 'X' + row]
  .map(
    (line, i) =>
      '<row r="' +
      (i + 1) +
      '">' +
      line
        .split(',')
        .map(
          (v, j) =>
            '<c r="' +
            String.fromCharCode(65 + j) +
            (i + 1) +
            '" t="inlineStr"><is><t>' +
            v +
            '</t></is></c>',
        )
        .join('') +
      '</row>',
  )
  .join('')
const ns = 'http://schemas.openxmlformats.org/'
const file = zipSync({
  'xl/workbook.xml': strToU8(
    '<workbook xmlns="' +
      ns +
      'spreadsheetml/2006/main" xmlns:r="' +
      ns +
      'officeDocument/2006/relationships"><sheets><sheet name="Orders" sheetId="1" r:id="rId1"/></sheets></workbook>',
  ),
  'xl/_rels/workbook.xml.rels': strToU8(
    '<Relationships xmlns="' +
      ns +
      'package/2006/relationships"><Relationship Id="rId1" Type="' +
      ns +
      'officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
  ),
  'xl/worksheets/sheet1.xml': strToU8(
    '<worksheet xmlns="' +
      ns +
      'spreadsheetml/2006/main"><sheetData>' +
      xml +
      '</sheetData></worksheet>',
  ),
})
const excel = await upload(file, 'xlsx')
assert.equal(excel.status, 200, await excel.text())
assert.equal((await get('health')).orders, initial + 2)
assert.ok((await get('imports')).length >= 4)
assert.ok(
  (await get('dashboard?source=imports')).rows.some(
    (r) => r.id === row.split(',')[0],
  ),
)
console.log('Accounts, roles, logout, CSV, Excel and history passed')
if (process.argv.includes('--benchmark')) {
  const { benchmark } = await import('./benchmark.mjs')
  await benchmark(base, cookie)
}
