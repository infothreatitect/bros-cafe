import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { Pool } from 'pg'

let pool: Pool | undefined

function readDatabaseUrl() {
  const contents = readFileSync(resolve(__dirname, '../../.env'), 'utf8')
  const assignment = contents
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line.startsWith('DATABASE_URL='))

  if (!assignment) {
    throw new Error('DATABASE_URL is not configured.')
  }

  let value = assignment.slice('DATABASE_URL='.length).trim()
  if (value.length >= 2) {
    const quote = value[0]
    if ((quote === '"' || quote === "'") && value[value.length - 1] === quote) {
      value = value.slice(1, -1)
    }
  }
  if (!value) {
    throw new Error('DATABASE_URL is not configured.')
  }

  return value
}

function normalizeSslMode(connectionString: string) {
  const connectionUrl = new URL(connectionString)
  const sslMode = connectionUrl.searchParams.get('sslmode')

  if (['prefer', 'require', 'verify-ca'].includes(sslMode ?? '')) {
    connectionUrl.searchParams.set('sslmode', 'verify-full')
  }

  return connectionUrl.toString()
}

export function getDatabasePool() {
  if (!pool) {
    pool = new Pool({
      connectionString: normalizeSslMode(readDatabaseUrl()),
      connectionTimeoutMillis: 10000,
      max: 5,
      application_name: 'bros-cafe-functions-emulator',
    })
  }

  return pool
}
