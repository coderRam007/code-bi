import EmbeddedPostgres from 'embedded-postgres'
import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

export async function startLocal(testing) {
  mkdirSync('.local', { recursive: true })
  const secret = '.local/db-password'
  if (!existsSync(secret))
    writeFileSync(secret, randomBytes(24).toString('hex'), {
      flag: 'wx',
      mode: 0o600,
    })
  const password = readFileSync(secret, 'utf8').trim()
  const port = testing ? 55433 : 55432
  const databaseDir = resolve(
    testing ? '.local/test-postgres' : '.local/postgres',
  )
  const pg = new EmbeddedPostgres({
    databaseDir,
    user: 'postgres',
    password,
    port,
    persistent: true,
    authMethod: 'scram-sha-256',
    postgresFlags: ['-h', '127.0.0.1'],
    initdbFlags: ['--encoding=UTF8', '--locale=C'],
  })
  process.env.DATABASE_URL =
    'postgresql://postgres:' + password + '@127.0.0.1:' + port + '/postgres'
  if (!existsSync(databaseDir + '/PG_VERSION')) await pg.initialise()
  await pg.start()
  return pg
}
