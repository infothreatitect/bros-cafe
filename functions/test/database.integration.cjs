const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { randomUUID } = require('node:crypto')
const { after, before, test } = require('node:test')
const pg = require('pg')
const { calculateOutletTaxMinor, daySummaryQuery, kitchenTicketsQuery } = require('../lib/domain.js')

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

test('an add-on link needs one target from the same outlet', async () => {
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
})

test('the app can edit the menu but never delete from it, and names are used once', async () => {
  const run = async (sql, values) => {
    await runtimeClient.query('SAVEPOINT step')
    try {
      return (await runtimeClient.query(sql, values)).rows[0]?.id ?? 'done'
    } catch (error) {
      await runtimeClient.query('ROLLBACK TO SAVEPOINT step')
      return error.code
    }
  }
  const scope = [ids.businessA, ids.outletA]
  await runtimeClient.query('BEGIN')
  try {
    const addItem = 'INSERT INTO menu_items (business_id, outlet_id, category_id, name, base_price_minor) VALUES ($1, $2, $3, $4, 100) RETURNING id'
    assert.equal(await run(addItem, [...scope, ids.categoryA, 'h2a ITEM']), '23505')
    assert.match(await run(addItem, [...scope, ids.categoryA, 'H2A Other']), /^.{36}$/)
    const addCategory = 'INSERT INTO menu_categories (business_id, outlet_id, name) VALUES ($1, $2, $3) RETURNING id'
    assert.equal(await run(addCategory, [...scope, 'H2A CATEGORY']), '23505')
    assert.match(await run(addCategory, [...scope, 'H2A New']), /^.{36}$/)
    assert.equal(await run('UPDATE menu_categories SET name = $2, is_active = true WHERE id = $1', [ids.categoryA, 'H2A Renamed']), 'done')
    const addAddon = 'INSERT INTO menu_modifiers (business_id, outlet_id, name, price_minor) VALUES ($1, $2, $3, 0) RETURNING id'
    const addon = await run(addAddon, [...scope, 'H2A Add-on'])
    assert.equal(await run(addAddon, [...scope, 'h2a add-on']), '23505')
    assert.equal(await run('UPDATE menu_modifiers SET price_minor = 5, is_active = false, version = version + 1 WHERE id = $1', [addon]), 'done')
    assert.equal(await run('INSERT INTO menu_modifier_links (business_id, outlet_id, modifier_id, item_id) VALUES ($1, $2, $3, $4)', [...scope, addon, ids.itemA]), 'done')
    assert.equal(await run('DELETE FROM menu_modifier_links WHERE modifier_id = $1', [addon]), 'done')
    for (const table of ['menu_items', 'menu_categories', 'menu_modifiers']) {
      assert.equal(await run(`DELETE FROM ${table} WHERE false`), '42501', table)
    }
  } finally {
    await runtimeClient.query('ROLLBACK')
  }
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
  assert.equal(await change(`allocation_state = 'REFUNDED', undo_reason = 'Wrong button'`), '23514')
  assert.equal(await change(`undone_at = now()`), '23514')
  assert.equal(await change(`allocation_state = 'REFUNDED', undo_reason = 'Wrong button', undone_at = now()`), 'saved')
})

test('the app can read its own daily summary, and no other outlet', async () => {
  const read = async (outlet, business) => (await runtimeClient.query(daySummaryQuery, [outlet, business, null])).rows
  const [summary] = await read(ids.outletA, ids.businessA)
  assert.equal(summary.day, summary.today)
  assert.deepEqual(summary.money, [{ tender_type: 'CASH', taken_minor: 200, undone_minor: 0 }])
  assert.deepEqual(summary.orders, { count: 1, value_minor: 1000, unpaid_minor: 800, cancelled: 0 })
  assert.deepEqual(summary.to_check.map((line) => [line.kind, line.order_number, line.amount_minor]), [['UNPAID', 'H2A-A', 800]])
  assert.deepEqual(await read(ids.outletA, ids.businessB), [])
})

// Everything here is rolled back, because the audit log cannot be cleaned up.
test('money counts on the café day it moved, so a finished day never changes', async () => {
  const run = (sql, values) => migrationClient.query(sql, values)
  const read = async (day) => (await run(daySummaryQuery, [ids.outletA, ids.businessA, day])).rows[0]
  const order = async (number, total, status = 'PLACED', [outlet, business] = [ids.outletA, ids.businessA]) => (await run(
    `INSERT INTO orders (business_id, outlet_id, business_day, order_number, channel, order_status, subtotal_minor, tax_minor, total_minor)
     VALUES ($1, $2, '2026-03-10', $3, 'TAKEAWAY', $4, $5, 0, $5) RETURNING id`,
    [business, outlet, number, status, total],
  )).rows[0].id
  const pay = (orderId, type, amount, at, undoneAt = null, [outlet, business] = [ids.outletA, ids.businessA]) => run(
    `INSERT INTO payment_allocations (order_id, business_id, outlet_id, tender_type, amount_minor, created_at, undone_at, allocation_state, undo_reason, idempotency_key)
     VALUES ($1, $2, $3, $4, $5, $6, $7, CASE WHEN $7::timestamptz IS NULL THEN 'SETTLED' ELSE 'REFUNDED' END,
             CASE WHEN $7::timestamptz IS NULL THEN NULL ELSE 'Test' END, gen_random_uuid())`,
    [orderId, business, outlet, type, amount, at, undoneAt],
  )
  const log = (action, orderId, metadata, reason, at) => run(
    `INSERT INTO audit_events (business_id, outlet_id, action, entity_type, entity_id, metadata, reason, created_at)
     VALUES ($1, $2, $3, 'order', $4, $5, $6, $7)`,
    [ids.businessA, ids.outletA, action, orderId, metadata, reason, at],
  )

  await run('BEGIN')
  try {
    await run(`UPDATE outlets SET timezone = 'Asia/Kolkata' WHERE id = $1`, [ids.outletA])
    const twoPayments = await order('#001', 1000)
    await pay(twoPayments, 'CASH', 400, '2026-03-10 04:00:00+05:30')
    await pay(twoPayments, 'UPI', 600, '2026-03-11 03:59:59+05:30')
    const paidNextDay = await order('#002', 500)
    await pay(paidNextDay, 'CASH', 500, '2026-03-11 04:00:00+05:30')
    const cancelledNextDay = await order('#003', 700, 'CANCELLED')
    await pay(cancelledNextDay, 'UPI', 700, '2026-03-10 12:00:00+05:30', '2026-03-11 11:00:00+05:30')
    await log('order.cancelled', cancelledNextDay, { returnedMinor: 700 }, 'Food was cold', '2026-03-11 11:00:00+05:30')
    const wrongButton = await order('#004', 300)
    await pay(wrongButton, 'CASH', 100, '2026-03-10 13:00:00+05:30', '2026-03-10 13:05:00+05:30')
    await log('payment.tender.undone', wrongButton, { tenderType: 'CASH', amountMinor: 100 }, 'Wrong button', '2026-03-10 13:05:00+05:30')
    const elsewhere = [ids.outletB, ids.businessB]
    await pay(await order('#001', 999, 'PLACED', elsewhere), 'CASH', 999, '2026-03-10 12:00:00+05:30', null, elsewhere)

    const before = await read('2026-03-09')
    assert.deepEqual([before.money, before.orders.count, before.to_check], [[], 0, []])

    const day = await read('2026-03-10')
    assert.equal(day.day, '2026-03-10')
    assert.deepEqual(day.money, [
      { tender_type: 'CASH', taken_minor: 500, undone_minor: 100 },
      { tender_type: 'UPI', taken_minor: 1300, undone_minor: 0 },
    ])
    assert.deepEqual(day.orders, { count: 3, value_minor: 1800, unpaid_minor: 300, cancelled: 1 })
    assert.deepEqual(day.to_check.map((line) => [line.kind, line.order_number, line.amount_minor, line.reason]), [
      ['UNPAID', '#004', 300, null],
      ['UNDONE', '#004', 100, 'Wrong button'],
    ])

    const next = await read('2026-03-11')
    assert.deepEqual(next.money, [
      { tender_type: 'CASH', taken_minor: 500, undone_minor: 0 },
      { tender_type: 'UPI', taken_minor: 0, undone_minor: 700 },
    ])
    assert.equal(next.orders.count, 0)
    assert.deepEqual(next.to_check.map((line) => [line.kind, line.order_number, line.business_day, line.amount_minor, line.returned_minor]), [
      ['CANCELLED', '#003', '2026-03-10', 700, 700],
    ])
  } finally {
    await run('ROLLBACK')
  }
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
      '009_payment_undone_at.sql',
      '010_menu_editing.sql',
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
