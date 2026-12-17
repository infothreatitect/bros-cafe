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

export async function assertRuntimeDatabaseRole() {
  const result = await getDatabasePool().query(`
    SELECT rolsuper AS is_superuser,
           EXISTS (
             SELECT 1
             FROM pg_catalog.pg_roles AS target_role
             WHERE target_role.rolname = 'neon_superuser'
               AND pg_catalog.pg_has_role(current_user, target_role.oid, 'MEMBER')
           ) AS is_neon_superuser_member
    FROM pg_catalog.pg_roles
    WHERE rolname = current_user
  `)

  const role = result.rows[0] as
    | { is_superuser: boolean; is_neon_superuser_member: boolean }
    | undefined

  if (!role || role.is_superuser || role.is_neon_superuser_member) {
    throw new Error('Runtime database role is not allowed.')
  }
}
