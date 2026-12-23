const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { randomUUID } = require('node:crypto')
const { after, before, test } = require('node:test')
const pg = require('pg')
const { calculateOutletTaxMinor, kitchenTicketsQuery } = require('../lib/domain.js')

function requireSafeIntegrationEnvironment() {
  if (process.env.ALLOW_DB_TESTS !== '1') {
    throw new Error('Database integration tests require ALLOW_DB_TESTS=1.')
  }

  const testUrl = process.env.TEST_DATABASE_URL
  const testMigrationUrl = process.env.TEST_MIGRATION_DATABASE_URL
  const runtimeUrl = process.env.DATABASE_URL
  const migrationUrl = process.env.MIGRATION_DATABASE_URL

  if (!testUrl || !testMigrationUrl || !runtimeUrl || !migrationUrl) {
    throw new Error('Database integration test URLs are not configured.')
  }

  if (
    testUrl === runtimeUrl
    || testUrl === migrationUrl
    || testMigrationUrl === runtimeUrl
    || testMigrationUrl === migrationUrl
    || testUrl === testMigrationUrl
  ) {
    throw new Error('Test database URLs must differ from development URLs and each other.')
  }
}

requireSafeIntegrationEnvironment()

async function requireTestEnvironment(client, label) {
  const result = await client.query(
    `SELECT environment
     FROM app_meta.branch_config
     WHERE singleton = true`,
  )
  if (result.rows[0]?.environment !== 'test') {
    throw new Error(
      `Database integration tests require app_meta.branch_config.environment='test' on the ${label}.`,
    )
  }
}

function normalizeSslMode(connectionString) {
  const url = new URL(connectionString)
  const sslMode = url.searchParams.get('sslmode')
  if (['prefer', 'require', 'verify-ca'].includes(sslMode ?? '')) {
    url.searchParams.set('sslmode', 'verify-full')
  }
  return url.toString()
}

function quoteIdentifier(identifier) {
  return `"${identifier.replaceAll('"', '""')}"`
}

const runtimeClient = new pg.Client({
  connectionString: normalizeSslMode(process.env.TEST_DATABASE_URL),
  connectionTimeoutMillis: 10000,
  application_name: 'bros-cafe-db-integration-runtime',
})
const migrationClient = new pg.Client({
  connectionString: normalizeSslMode(process.env.TEST_MIGRATION_DATABASE_URL),
  connectionTimeoutMillis: 10000,
  application_name: 'bros-cafe-db-integration-owner',
})

const ids = {
  businessA: randomUUID(),
  businessB: randomUUID(),
  outletA: randomUUID(),
  outletB: randomUUID(),
  tableA: randomUUID(),
  tableB: randomUUID(),
  categoryA: randomUUID(),
  itemA: randomUUID(),
  orderA: randomUUID(),
  orderB: randomUUID(),
  lineA: randomUUID(),
  ticketA: randomUUID(),
  allocationA: randomUUID(),
}

before(async () => {
  await migrationClient.connect()
  await runtimeClient.connect()
  await requireTestEnvironment(migrationClient, 'test migration database')

  await migrationClient.query('BEGIN')
  try {
    await migrationClient.query(
      `INSERT INTO businesses (id, name)
       VALUES ($1, 'H2A Business A'), ($2, 'H2A Business B')`,
      [ids.businessA, ids.businessB],
    )
    await migrationClient.query(
      `INSERT INTO outlets (id, business_id, name, timezone)
       VALUES ($1, $2, 'H2A Outlet A', 'UTC'),
              ($3, $4, 'H2A Outlet B', 'UTC')`,
      [ids.outletA, ids.businessA, ids.outletB, ids.businessB],
    )
    await migrationClient.query(
      `INSERT INTO tables (id, outlet_id, business_id, label)
       VALUES ($1, $2, $3, 'H2A-A'), ($4, $5, $6, 'H2A-B')`,
      [ids.tableA, ids.outletA, ids.businessA, ids.tableB, ids.outletB, ids.businessB],
    )
    await migrationClient.query(
      `INSERT INTO menu_categories (id, business_id, outlet_id, name)
       VALUES ($1, $2, $3, 'H2A Category')`,
      [ids.categoryA, ids.businessA, ids.outletA],
    )
    await migrationClient.query(
      `INSERT INTO menu_items (
         id, business_id, outlet_id, category_id, name, base_price_minor
       ) VALUES ($1, $2, $3, $4, 'H2A Item', 1000)`,
      [ids.itemA, ids.businessA, ids.outletA, ids.categoryA],
    )
    await migrationClient.query(
      `INSERT INTO outlet_tax_settings (
         business_id, outlet_id, tax_rate_basis_points, is_enabled
       ) VALUES ($1, $2, 0, false)`,
      [ids.businessA, ids.outletA],
    )
    await migrationClient.query(
      `INSERT INTO orders (
         id, business_id, outlet_id, table_id, business_day, order_number, channel,
         subtotal_minor, tax_minor, total_minor
       ) VALUES
         ($1, $2, $3, $4, outlet_business_day($3), 'H2A-A', 'DINE_IN', 1000, 0, 1000),
         ($5, $6, $7, $8, '2026-01-01', 'H2A-B', 'DINE_IN', 1000, 0, 1000)`,
      [ids.orderA, ids.businessA, ids.outletA, ids.tableA,
       ids.orderB, ids.businessB, ids.outletB, ids.tableB],
    )
    await migrationClient.query(
      `INSERT INTO order_lines (
         id, order_id, menu_item_id, business_id, outlet_id,
         name_snapshot, quantity, unit_price_minor, line_total_minor, modifier_snapshot
       ) VALUES ($1, $2, $3, $4, $5, 'H2A Item', 1, 1000, 1000,
                 '[{"name": "Extra cheese", "priceMinor": 2000}]')`,
      [ids.lineA, ids.orderA, ids.itemA, ids.businessA, ids.outletA],
    )
    await migrationClient.query(
      `INSERT INTO kitchen_tickets (
         id, order_id, business_id, outlet_id, status
       ) VALUES ($1, $2, $3, $4, 'NEW')`,
      [ids.ticketA, ids.orderA, ids.businessA, ids.outletA],
    )
    await migrationClient.query(
      `INSERT INTO payment_allocations (
         id, order_id, business_id, outlet_id, tender_type, amount_minor,
         allocation_state, idempotency_key
       ) VALUES ($1, $2, $3, $4, 'CASH', 200, 'SETTLED', 'h2a-settled')`,
      [ids.allocationA, ids.orderA, ids.businessA, ids.outletA],
    )
    await migrationClient.query(
      `DROP TABLE IF EXISTS public.runtime_role_drop_probe;
       CREATE TABLE public.runtime_role_drop_probe (id integer PRIMARY KEY)`
    )
    await migrationClient.query('COMMIT')
  } catch (error) {
    await migrationClient.query('ROLLBACK')
    throw error
  }
})

after(async () => {
  await migrationClient.query('BEGIN')
  try {
    await migrationClient.query('DELETE FROM payment_allocations WHERE id = $1', [ids.allocationA])
    await migrationClient.query('DELETE FROM kitchen_tickets WHERE id = $1', [ids.ticketA])
    await migrationClient.query('DELETE FROM order_lines WHERE id = $1', [ids.lineA])
    await migrationClient.query('DELETE FROM orders WHERE id IN ($1, $2)', [ids.orderA, ids.orderB])
    await migrationClient.query('DELETE FROM order_counters WHERE outlet_id IN ($1, $2)', [ids.outletA, ids.outletB])
    await migrationClient.query('DELETE FROM menu_items WHERE id = $1', [ids.itemA])
    await migrationClient.query('DELETE FROM menu_categories WHERE id = $1', [ids.categoryA])
    await migrationClient.query(
      'DELETE FROM outlet_tax_settings WHERE business_id = $1 AND outlet_id = $2',
      [ids.businessA, ids.outletA],
    )
    await migrationClient.query('DELETE FROM tables WHERE id IN ($1, $2)', [ids.tableA, ids.tableB])
    await migrationClient.query('DELETE FROM outlets WHERE id IN ($1, $2)', [ids.outletA, ids.outletB])
    await migrationClient.query('DELETE FROM businesses WHERE id IN ($1, $2)', [ids.businessA, ids.businessB])
    await migrationClient.query('DROP TABLE IF EXISTS public.runtime_role_drop_probe')
    await migrationClient.query('COMMIT')
  } catch {
    await migrationClient.query('ROLLBACK')
  }
  await runtimeClient.end()
  await migrationClient.end()
})

test('runtime role cannot read or change another business or outlet', async () => {
  const read = await runtimeClient.query(
    `SELECT id FROM orders
     WHERE id = $1 AND business_id = $2 AND outlet_id = $3`,
    [ids.orderB, ids.businessA, ids.outletA],
  )
  assert.equal(read.rowCount, 0)

  const write = await runtimeClient.query(
    `UPDATE orders SET note = 'blocked'
     WHERE id = $1 AND business_id = $2 AND outlet_id = $3`,
    [ids.orderB, ids.businessA, ids.outletA],
  )
  assert.equal(write.rowCount, 0)
})

test('the kitchen list is oldest first, and finished orders are marked', async () => {
  const list = async () => (await runtimeClient.query(kitchenTicketsQuery, [ids.outletA, ids.businessA])).rows
  const [ticket, ...others] = await list()
  assert.equal(others.length, 0)
  assert.deepEqual(Object.keys(ticket).sort(), ['done', 'id', 'items', 'order_number', 'status', 'table_label', 'waiting_minutes'])
  assert.deepEqual(ticket.items, [{ name: 'H2A Item', quantity: 1, addons: ['Extra cheese'] }])
  assert.equal(ticket.waiting_minutes, 0)
  assert.equal((await runtimeClient.query(kitchenTicketsQuery, [ids.outletB, ids.businessA])).rowCount, 0)

  const secondOrder = randomUUID()
  await migrationClient.query(
    `INSERT INTO orders (id, business_id, outlet_id, business_day, order_number, channel, subtotal_minor, tax_minor, total_minor)
     VALUES ($1, $2, $3, outlet_business_day($3), 'H2A-OLDER', 'TAKEAWAY', 1000, 0, 1000)`,
    [secondOrder, ids.businessA, ids.outletA],
  )
  try {
    await migrationClient.query(
      `INSERT INTO kitchen_tickets (order_id, business_id, outlet_id, status, created_at)
       VALUES ($1, $2, $3, 'NEW', now() - interval '16 minutes 30 seconds')`,
      [secondOrder, ids.businessA, ids.outletA],
    )
    assert.deepEqual((await list()).map((row) => [row.order_number, row.waiting_minutes]), [['H2A-OLDER', 16], ['H2A-A', 0]])

    for (const [status, changed, done] of [
      ['READY', '1 hour', false],
      ['CANCELLED', '9 minutes', false],
      ['CANCELLED', '11 minutes', true],
      ['SERVED', '0 minutes', true],
    ]) {
      await migrationClient.query(
        `UPDATE kitchen_tickets SET status = $2, updated_at = now() - $3::interval WHERE order_id = $1`,
        [secondOrder, status, changed],
      )
      assert.equal((await list())[0].done, done, `${status} ${changed} ago`)
    }
  } finally {
    await migrationClient.query('DELETE FROM kitchen_tickets WHERE order_id = $1', [secondOrder])
    await migrationClient.query('DELETE FROM orders WHERE id = $1', [secondOrder])
  }
})

test('cash collection response exposes only the order, its day and table, and the amount due', async () => {
  const result = await runtimeClient.query(
    `SELECT o.id, o.order_number, o.business_day::text, tables.label AS table_label,
            GREATEST(o.total_minor - settled.amount_minor, 0)::integer AS amount_due_minor
     FROM orders o
     LEFT JOIN tables ON tables.id = o.table_id
     CROSS JOIN LATERAL (
       SELECT COALESCE(SUM(p.amount_minor) FILTER (WHERE p.allocation_state = 'SETTLED'), 0) AS amount_minor
       FROM payment_allocations p
       WHERE p.order_id = o.id
     ) settled
     WHERE o.business_id = $1 AND o.outlet_id = $2
       AND o.payment_status = 'UNPAID'
       AND o.order_status NOT IN ('CANCELLED', 'REFUND_PENDING', 'REFUNDED')
       AND o.total_minor > settled.amount_minor
     ORDER BY o.created_at`,
    [ids.businessA, ids.outletA],
  )

  assert.equal(result.rowCount, 1)
  assert.deepEqual(Object.keys(result.rows[0]).sort(), [
    'amount_due_minor',
    'business_day',
    'id',
    'order_number',
    'table_label',
  ])
  assert.equal(result.rows[0].amount_due_minor, 800)
})

test('quote tax reads the enabled outlet setting and zeroes disabled tax', async () => {
  await migrationClient.query(
    `UPDATE outlet_tax_settings
     SET tax_rate_basis_points = 500, is_enabled = true
     WHERE business_id = $1 AND outlet_id = $2`,
    [ids.businessA, ids.outletA],
  )
  const enabled = await runtimeClient.query(
    `SELECT tax_rate_basis_points, is_enabled
     FROM outlet_tax_settings
     WHERE business_id = $1 AND outlet_id = $2`,
    [ids.businessA, ids.outletA],
  )
  assert.equal(
    calculateOutletTaxMinor(1000, {
      isEnabled: enabled.rows[0].is_enabled,
      taxRateBasisPoints: enabled.rows[0].tax_rate_basis_points,
    }),
    50,
  )

  await migrationClient.query(
    `UPDATE outlet_tax_settings
     SET is_enabled = false
     WHERE business_id = $1 AND outlet_id = $2`,
    [ids.businessA, ids.outletA],
  )
  const disabled = await runtimeClient.query(
    `SELECT tax_rate_basis_points, is_enabled
     FROM outlet_tax_settings
     WHERE business_id = $1 AND outlet_id = $2`,
    [ids.businessA, ids.outletA],
  )
  assert.equal(
    calculateOutletTaxMinor(1000, {
      isEnabled: disabled.rows[0].is_enabled,
      taxRateBasisPoints: disabled.rows[0].tax_rate_basis_points,
    }),
    0,
  )
})

test('bros_app cannot create or drop tables or change audit events', async () => {
  await assert.rejects(
    runtimeClient.query('CREATE TABLE public.runtime_role_create_probe (id integer)'),
    (error) => error?.code === '42501',
  )
  await assert.rejects(
    runtimeClient.query('DROP TABLE public.runtime_role_drop_probe'),
    (error) => error?.code === '42501',
  )
  await assert.rejects(
    runtimeClient.query('UPDATE public.audit_events SET action = action WHERE false'),
    (error) => error?.code === '42501',
  )
  await assert.rejects(
    runtimeClient.query('DELETE FROM public.audit_events WHERE false'),
    (error) => error?.code === '42501',
  )
})

test('menu items accept only a known veg marking, or none', async () => {
  const setDiet = (diet) => runtimeClient.query(
    'UPDATE menu_items SET diet = $2 WHERE id = $1 RETURNING diet',
    [ids.itemA, diet],
  )
  assert.equal((await setDiet('NON_VEG')).rows[0].diet, 'NON_VEG')
  assert.equal((await setDiet(null)).rows[0].diet, null)
  await assert.rejects(setDiet('MAYBE'), (error) => error?.code === '23514')
})

test('an add-on link needs one target from the same outlet, and the app can only read it', async () => {
  await migrationClient.query('BEGIN')
  try {
    const addon = await migrationClient.query(
      `INSERT INTO menu_modifiers (business_id, outlet_id, name, price_minor)
       VALUES ($1, $2, 'H2A Add-on', 2000) RETURNING id`,
      [ids.businessA, ids.outletA],
    )
    const link = async (businessId, outletId, categoryId, itemId) => {
      await migrationClient.query('SAVEPOINT link')
      try {
        await migrationClient.query(
          `INSERT INTO menu_modifier_links (business_id, outlet_id, modifier_id, category_id, item_id)
           VALUES ($1, $2, $3, $4, $5)`,
          [businessId, outletId, addon.rows[0].id, categoryId, itemId],
        )
        return 'saved'
      } catch (error) {
        await migrationClient.query('ROLLBACK TO SAVEPOINT link')
        return error.code
      }
    }
    assert.equal(await link(ids.businessA, ids.outletA, null, null), '23514')
    assert.equal(await link(ids.businessA, ids.outletA, ids.categoryA, ids.itemA), '23514')
    assert.equal(await link(ids.businessB, ids.outletB, null, ids.itemA), '23503')
    assert.equal(await link(ids.businessA, ids.outletA, null, ids.itemA), 'saved')
    assert.equal(await link(ids.businessA, ids.outletA, null, ids.itemA), '23505')
  } finally {
    await migrationClient.query('ROLLBACK')
  }
  await runtimeClient.query('SELECT 1 FROM menu_modifier_links LIMIT 1')
  await assert.rejects(
    runtimeClient.query('DELETE FROM menu_modifier_links WHERE false'),
    (error) => error?.code === '42501',
  )
})

test('the café day starts at 4 AM local time', async () => {
  await migrationClient.query('BEGIN')
  try {
    await migrationClient.query(`UPDATE outlets SET timezone = 'Asia/Kolkata' WHERE id = $1`, [ids.outletA])
    const day = async (moment) => (await migrationClient.query(
      'SELECT outlet_business_day($1, $2)::text AS day', [ids.outletA, moment],
    )).rows[0].day
    assert.equal(await day('2027-01-15T03:59:59+05:30'), '2027-01-14')
    assert.equal(await day('2027-01-15T04:00:00+05:30'), '2027-01-15')
  } finally {
    await migrationClient.query('ROLLBACK')
  }
})

const NEXT_NUMBER_SQL = 'SELECT order_number FROM next_order_number($1, $2)'

test('ten orders at the same moment get ten different numbers', async () => {
  const pool = new pg.Pool({
    connectionString: normalizeSslMode(process.env.TEST_DATABASE_URL),
    connectionTimeoutMillis: 10000,
    max: 10,
  })
  try {
    const numbers = await Promise.all(Array.from({ length: 10 }, async () => (
      await pool.query(NEXT_NUMBER_SQL, [ids.businessB, ids.outletB])
    ).rows[0].order_number))
    assert.deepEqual(numbers.sort(), [
      '#001', '#002', '#003', '#004', '#005', '#006', '#007', '#008', '#009', '#010',
    ])
  } finally {
    await pool.end()
  }
})

test('a failed order leaves no gap, and numbers continue past 999', async () => {
  const next = async () => (
    await runtimeClient.query(NEXT_NUMBER_SQL, [ids.businessA, ids.outletA])
  ).rows[0].order_number

  await runtimeClient.query('BEGIN')
  assert.equal(await next(), '#001')
  await runtimeClient.query('ROLLBACK')
  assert.equal(await next(), '#001')

  await migrationClient.query('UPDATE order_counters SET last_number = 999 WHERE outlet_id = $1', [ids.outletA])
  assert.equal(await next(), '#1000')
})

test('an order needs a place that fits it, and a number is used once a day', async () => {
  await runtimeClient.query('BEGIN')
  try {
    const save = async (channel, tableId, day, number) => {
      await runtimeClient.query('SAVEPOINT place')
      try {
        await runtimeClient.query(
          `INSERT INTO orders (business_id, outlet_id, table_id, business_day, order_number, channel,
             subtotal_minor, tax_minor, total_minor)
           VALUES ($1, $2, $3, $4, $5, $6, 0, 0, 0)`,
          [ids.businessA, ids.outletA, tableId, day, number, channel],
        )
        return 'saved'
      } catch (error) {
        await runtimeClient.query('ROLLBACK TO SAVEPOINT place')
        return error.code
      }
    }
    assert.equal(await save('DINE_IN', null, '2026-01-02', '#001'), '23514')
    assert.equal(await save('TAKEAWAY', ids.tableA, '2026-01-02', '#001'), '23514')
    assert.equal(await save('DINE_IN', ids.tableB, '2026-01-02', '#001'), '23503')
    assert.equal(await save('DINE_IN', ids.tableA, '2026-01-02', '#001'), 'saved')
    assert.equal(await save('TAKEAWAY', null, '2026-01-02', '#001'), '23505')
    assert.equal(await save('TAKEAWAY', null, '2026-01-03', '#001'), 'saved')
  } finally {
    await runtimeClient.query('ROLLBACK')
  }
})

test('the app can undo a payment only with a reason, and can never change its amount', async () => {
  const change = async (set) => {
    await runtimeClient.query('BEGIN')
    try {
      await runtimeClient.query(`UPDATE payment_allocations SET ${set} WHERE id = $1`, [ids.allocationA])
      return 'saved'
    } catch (error) {
      return error.code
    } finally {
      await runtimeClient.query('ROLLBACK')
    }
  }
  assert.equal(await change(`amount_minor = 1`), '42501')
  assert.equal(await change(`tender_type = 'UPI'`), '42501')
  assert.equal(await change(`allocation_state = 'REFUNDED'`), '23514')
  assert.equal(await change(`allocation_state = 'REFUNDED', undo_reason = 'Wrong button'`), 'saved')
})

test('an FSSAI number has 14 digits', async () => {
  await migrationClient.query('BEGIN')
  try {
    const save = (value) => migrationClient.query('UPDATE outlets SET fssai_number = $2 WHERE id = $1', [ids.outletA, value])
    await save('12345678901234')
    await assert.rejects(save('1234567890123'), { code: '23514' })
  } finally {
    await migrationClient.query('ROLLBACK')
  }
})

test('all migrations apply cleanly on an empty database', async () => {
  const schemaName = `h2a_migration_${randomUUID().replaceAll('-', '')}`
  await migrationClient.query(`CREATE SCHEMA ${quoteIdentifier(schemaName)}`)
  await migrationClient.query(
    `SET search_path TO ${quoteIdentifier(schemaName)}, public`,
  )

  try {
    const migrationsDirectory = join(__dirname, '..', '..', 'migrations')
    for (const filename of [
      '001_staff_foundation.sql',
      '002_operational_foundation.sql',
      '003_qr_token_scoping.sql',
      '004_tenant_scoping_and_runtime_role.sql',
      '005_menu_item_diet.sql',
      '006_menu_addons.sql',
      '007_tables_and_order_numbers.sql',
      '008_payments_cancel_bill.sql',
    ]) {
      await migrationClient.query(
        readFileSync(join(migrationsDirectory, filename), 'utf8'),
      )
    }

    const result = await migrationClient.query(
      `SELECT count(*)::integer AS table_count
       FROM information_schema.tables
       WHERE table_schema = $1`,
      [schemaName],
    )
    assert.ok(result.rows[0].table_count > 0)
  } finally {
    await migrationClient.query('RESET search_path')
    await migrationClient.query(`DROP SCHEMA ${quoteIdentifier(schemaName)} CASCADE`)
  }
})
