import express from 'express'
import { rateLimit } from 'express-rate-limit'
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { parse } from 'csv-parse/sync'
import { readSheet } from 'read-excel-file/node'
import { channels, regions } from './seed.mjs'

const digest = (value) => createHash('sha256').update(value).digest('hex')
const derive = (password, salt) =>
  promisify(scrypt)(password, salt, 64, {
    N: 131072,
    r: 8,
    p: 1,
    maxmem: 160 * 1024 * 1024,
  })
const profile = { email: true, admin: true }
const cookie = { httpOnly: true, sameSite: 'strict', path: '/api' }
const ttl = 8 * 3600000
const fail = (res, status, error) => res.status(status).json({ error })

export function access(app, db) {
  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store')
    if (!/^(127\.0\.0\.1|localhost):\d+$/.test(req.headers.host))
      return res.sendStatus(403)
    if (req.method === 'POST' && req.get('X-Code-BI') !== '1')
      return res.sendStatus(403)
    next()
  })
  app.post(
    ['/api/register', '/api/login'],
    rateLimit({
      windowMs: 60000,
      limit: 12,
      message: { error: 'Try again in a minute.' },
    }),
    express.json({ limit: '4kb' }),
    async (req, res) => {
      const { email: input, password } = req.body ?? {}
      const email = typeof input === 'string' ? input.trim().toLowerCase() : ''
      if (
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        email.length > 254 ||
        typeof password !== 'string' ||
        password.length < 12 ||
        password.length > 128
      )
        return fail(
          res,
          400,
          'Enter a valid email and a password of 12–128 characters.',
        )
      let user
      if (req.path === '/api/register') {
        const salt = randomBytes(16).toString('hex')
        const hash = salt + ':' + (await derive(password, salt)).toString('hex')
        try {
          user = await db.$transaction(async (tx) => {
            await tx.$executeRawUnsafe('LOCK TABLE "Account" IN EXCLUSIVE MODE')
            return tx.account.create({
              data: { email, hash, admin: (await tx.account.count()) === 0 },
            })
          })
        } catch (e) {
          if (e.code === 'P2002')
            return fail(res, 409, 'Email already registered.')
          throw e
        }
      } else {
        user = await db.account.findUnique({ where: { email } })
        const [salt, key] = user?.hash.split(':') ?? ['missing', '']
        const computed = await derive(password, salt)
        if (!user || !timingSafeEqual(computed, Buffer.from(key, 'hex')))
          return fail(res, 401, 'Incorrect email or password.')
      }
      const token = randomBytes(32).toString('hex')
      await db.session.deleteMany({ where: { expires: { lte: new Date() } } })
      await db.session.create({
        data: {
          digest: digest(token),
          accountId: user.id,
          expires: new Date(Date.now() + ttl),
        },
      })
      res
        .cookie('bi', token, { ...cookie, maxAge: ttl })
        .json({ email: user.email, admin: user.admin })
    },
  )
  app.use('/api', async (req, res, next) => {
    const token = req.headers.cookie?.match(/(?:^|; *)bi=([a-f0-9]{64})/)?.[1]
    const session =
      token &&
      (await db.session.findUnique({
        where: { digest: digest(token) },
        include: { account: { select: profile } },
      }))
    if (!session || session.expires <= new Date())
      return fail(res, 401, 'Sign in required.')
    req.session = session
    next()
  })
  app.get('/api/me', (req, res) => res.json(req.session.account))
  app.post('/api/logout', async (req, res) => {
    await db.session.deleteMany({ where: { digest: req.session.digest } })
    res.clearCookie('bi', cookie).sendStatus(204)
  })
  app.use('/api/imports', (req, res, next) =>
    req.session.account.admin
      ? next()
      : fail(res, 403, 'Admin access required.'),
  )
  app.get('/api/imports', async (req, res) =>
    res.json(
      await db.batch.findMany({
        orderBy: { created: 'desc' },
        take: 50,
        include: { account: { select: { email: true } } },
      }),
    ),
  )
  app.post(
    '/api/imports',
    express.raw({ type: 'application/octet-stream', limit: '2mb' }),
    async (req, res) => {
      const filename = String(req.query.name ?? '')
        .slice(0, 160)
        .replaceAll('\0', '')
      const meta = { filename, accountId: req.session.accountId }
      let rows
      try {
        rows = await validate(filename, req.body)
        await db.batch.create({
          data: {
            ...meta,
            count: rows.length,
            orders: { createMany: { data: rows } },
          },
        })
      } catch (e) {
        if (rows && e.code !== 'P2002') throw e
        const error = rows
          ? 'An order ID already exists.'
          : e instanceof Invalid
            ? e.message
            : 'Cannot read file. Check the format and column count.'
        await db.batch.create({ data: { ...meta, count: 0, error } })
        return fail(res, 400, error)
      }
      res.json({ count: rows.length })
    },
  )
}

class Invalid extends Error {}
async function validate(name, body) {
  if (!Buffer.isBuffer(body) || !/\.(csv|xlsx)$/i.test(name))
    throw new Invalid('Choose CSV or XLSX.')
  const [headers, ...rows] = /\.csv$/i.test(name)
    ? parse(body, { bom: true, skip_empty_lines: true, trim: true })
    : await readSheet(body, 1)
  if (
    headers?.join(',') !==
    'Order,Date,Customer,Region,Channel,Revenue USD,Profit USD'
  )
    throw new Invalid('Headers must match the CSV template.')
  if (!rows.length || rows.length > 5000)
    throw new Invalid('Provide 1–5,000 orders.')
  const seen = new Set()
  return rows.map((row, i) => {
    const [id, date, customer, region, channel, sales, profit] = row.map((v) =>
      v instanceof Date ? v.toISOString().slice(0, 10) : String(v ?? '').trim(),
    )
    const placedAt = new Date(date + 'T00:00:00Z')
    const check = (ok, field) => {
      if (!ok) throw new Invalid('Row ' + (i + 2) + ' — ' + field)
    }
    check(
      /^[A-Za-z0-9][\w.-]{0,63}$/.test(id) && !seen.has(id),
      'Invalid or duplicate order ID',
    )
    seen.add(id)
    check(
      /^(19|20)\d\d-\d\d-\d\d$/.test(date) &&
        Number.isFinite(+placedAt) &&
        placedAt.toISOString().startsWith(date),
      'Use YYYY-MM-DD',
    )
    check(
      customer &&
        customer.length <= 120 &&
        !/^[=+@-]|[\x00-\x1f]/.test(customer),
      'Invalid customer',
    )
    check(regions.includes(region), 'Unknown region')
    check(channels.includes(channel), 'Unknown channel')
    check(
      /^\d{1,9}$/.test(sales) && /^-?\d{1,9}$/.test(profit),
      'Use whole USD amounts and nonnegative revenue',
    )
    return {
      id,
      placedAt,
      customer,
      region,
      channel,
      sales: +sales,
      profit: +profit,
    }
  })
}
