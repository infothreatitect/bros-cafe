import { getAuth } from 'firebase-admin/auth'
import { initializeApp } from 'firebase-admin/app'
import { onRequest } from 'firebase-functions/v2/https'
import type { Request, Response } from 'express'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { getDatabasePool } from './database'
import { calculateTaxMinor, isAllowedKitchenTransition } from './domain'

const projectId = process.env.GCLOUD_PROJECT ?? 'demo-bros-cafe'
if (!projectId.startsWith('demo-') || !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
  throw new Error('Functions must run with the local Firebase Auth emulator and a demo project.')
}

initializeApp({ projectId })

interface AccessContext {
  userId: string
  membershipId: string
  uid: string
  email: string
  businessId: string
  outletId: string
  role: string
}

function isInvalidAuthToken(error: unknown) {
  if (typeof error !== 'object' || error === null || !('code' in error)) return false
  const code = (error as { code?: unknown }).code
  return typeof code === 'string'
    && ['auth/argument-error', 'auth/id-token-expired', 'auth/invalid-id-token'].includes(code)
}

function bearerToken(req: Request) {
  return req.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1]
}

function requireRoles(
  context: AccessContext,
  res: Response,
  requestId: string,
  roles: string[],
) {
  if (!roles.includes(context.role)) {
    res.status(403).json({ error: { code: 'FORBIDDEN', request_id: requestId } })
    return false
  }
  return true
}

function isJsonObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isUuid(value: string | undefined): value is string {
  return typeof value === 'string'
    && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
}

async function getAccessContext(req: Request, res: Response, requestId: string): Promise<AccessContext | null> {
  const token = bearerToken(req)
  if (!token) {
    res.status(401).json({ error: { code: 'UNAUTHENTICATED', request_id: requestId } })
    return null
  }

  let identity
  try {
    identity = await getAuth().verifyIdToken(token)
  } catch (error) {
    if (isInvalidAuthToken(error)) {
      res.status(401).json({ error: { code: 'UNAUTHENTICATED', request_id: requestId } })
      return null
    }
    res.status(503).json({ error: { code: 'AUTH_UNAVAILABLE', request_id: requestId } })
    return null
  }

  try {
    const requestedMembershipId = req.get('x-staff-membership') ?? null
    if (requestedMembershipId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestedMembershipId)) {
      res.status(400).json({ error: { code: 'VALIDATION_ERROR', request_id: requestId } })
      return null
    }
    const result = await getDatabasePool().query(
      `SELECT u.id AS user_id, u.email, m.id AS membership_id, m.role, m.business_id,
              COALESCE(m.outlet_id, (SELECT o.id FROM outlets o
               WHERE o.business_id = m.business_id AND o.status = 'active'
               ORDER BY o.created_at LIMIT 1)) AS outlet_id
       FROM users u
       JOIN memberships m ON m.user_id = u.id
       LEFT JOIN businesses b ON b.id = m.business_id
       WHERE u.auth_provider = 'firebase'
         AND u.auth_subject = $1
         AND u.status = 'active'
         AND m.status = 'active'
         AND (m.business_id IS NULL OR b.status = 'active')
         AND (m.outlet_id IS NULL OR EXISTS (
           SELECT 1 FROM outlets active_outlet
           WHERE active_outlet.id = m.outlet_id
             AND active_outlet.business_id = m.business_id
             AND active_outlet.status = 'active'
         ))
         AND ($2::uuid IS NULL OR m.id = $2::uuid)
       ORDER BY m.created_at`,
      [identity.uid, requestedMembershipId],
    )

    if (result.rowCount === 0) {
      res.status(403).json({ error: { code: 'FORBIDDEN', request_id: requestId } })
      return null
    }

    const row = result.rows[0]

    if (!row.outlet_id) {
      res.status(403).json({ error: { code: 'NO_OUTLET_ACCESS', request_id: requestId } })
      return null
    }

    return {
      userId: row.user_id,
      membershipId: row.membership_id,
      uid: identity.uid,
      email: row.email,
      businessId: row.business_id,
      outletId: row.outlet_id,
      role: row.role,
    }
  } catch {
    res.status(503).json({ error: { code: 'STAFF_ACCESS_UNAVAILABLE', request_id: requestId } })
    return null
  }
}

async function audit(context: AccessContext, requestId: string, action: string, entityType: string, entityId: string, metadata: object = {}) {
  await getDatabasePool().query(
    `INSERT INTO audit_events
       (actor_user_id, business_id, outlet_id, action, entity_type, entity_id, request_id, metadata)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)`,
    [context.userId, context.businessId, context.outletId, action, entityType, entityId, requestId, JSON.stringify(metadata)],
  )
}

async function handleMe(req: Request, res: Response, requestId: string) {
  if (req.method !== 'GET') {
    res.status(405).json({ error: { code: 'METHOD_NOT_ALLOWED', request_id: requestId } })
    return
  }
  const context = await getAccessContext(req, res, requestId)
  if (!context) return

  await audit(context, requestId, 'auth.staff_profile.viewed', 'user', context.userId)
  const result = await getDatabasePool().query(
    `SELECT m.id, m.role, o.name AS outlet_name
     FROM users u
     JOIN memberships m ON m.user_id = u.id
     LEFT JOIN outlets o ON o.id = m.outlet_id
     WHERE u.id = $1 AND m.status = 'active'
     ORDER BY m.created_at`,
    [context.userId],
  )

  res.status(200).json({
    user: { uid: context.uid, email: context.email },
    memberships: result.rows.map((row) => ({
      id: row.id,
      role: row.role,
      ...(row.outlet_name ? { outletName: row.outlet_name } : {}),
    })),
  })
}

async function handleMenu(req: Request, res: Response, requestId: string) {
  const context = await getAccessContext(req, res, requestId)
  if (!context) return
  if (!requireRoles(context, res, requestId, ['Business owner', 'Outlet manager', 'Cashier'])) return
  const result = await getDatabasePool().query(
    `SELECT c.id AS category_id, c.name AS category_name, c.display_order,
            i.id, i.name, i.description, i.status, i.base_price_minor,
            i.currency, i.tax_rate_basis_points, i.is_featured
     FROM menu_categories c
     LEFT JOIN menu_items i ON i.category_id = c.id
     WHERE c.business_id = $1 AND c.outlet_id = $2 AND c.is_active = true
     ORDER BY c.display_order, i.name`,
    [context.businessId, context.outletId],
  )

  const categories = new Map<string, { id: string; name: string; items: unknown[] }>()
  for (const row of result.rows) {
    if (!categories.has(row.category_id)) {
      categories.set(row.category_id, { id: row.category_id, name: row.category_name, items: [] })
    }
    if (row.id) {
      categories.get(row.category_id)?.items.push({
        id: row.id,
        name: row.name,
        description: row.description,
        status: row.status,
        priceMinor: row.base_price_minor,
        currency: row.currency,
        taxRateBasisPoints: row.tax_rate_basis_points,
        featured: row.is_featured,
      })
    }
  }

  res.status(200).json({ categories: [...categories.values()], request_id: requestId })
}

interface QrContext {
  businessId: string
  outletId: string
  tableId: string
  tableLabel: string
}

const publicRateBuckets = new Map<string, { startedAt: number; count: number }>()

function allowPublicRequest(req: Request, res: Response, requestId: string) {
  const now = Date.now()
  const key = req.ip || 'unknown'
  const bucket = publicRateBuckets.get(key)
  if (!bucket || now - bucket.startedAt >= 60_000) {
    publicRateBuckets.set(key, { startedAt: now, count: 1 })
    if (publicRateBuckets.size > 2000) {
      for (const [ip, current] of publicRateBuckets) {
        if (now - current.startedAt >= 60_000) publicRateBuckets.delete(ip)
      }
    }
    return true
  }
  if (bucket.count >= 60) {
    res.status(429).json({ error: { code: 'RATE_LIMITED', request_id: requestId } })
    return false
  }
  bucket.count += 1
  return true
}

function hashQrToken(token: string) {
  return createHash('sha256').update(token).digest('hex')
}

async function resolveQrToken(token: unknown): Promise<QrContext | null> {
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null
  const result = await getDatabasePool().query(
    `SELECT b.id AS business_id, o.id AS outlet_id, t.id AS table_id, t.label AS table_label
     FROM qr_tokens q
     JOIN tables t ON t.id = q.table_id AND t.outlet_id = q.outlet_id
     JOIN outlets o ON o.id = t.outlet_id AND o.business_id = t.business_id
     JOIN businesses b ON b.id = o.business_id
     WHERE q.token_hash = $1 AND q.status = 'ACTIVE'
       AND t.status <> 'OUT_OF_SERVICE' AND o.status = 'active' AND b.status = 'active'
     LIMIT 1`,
    [hashQrToken(token)],
  )
  if (result.rowCount === 0) return null
  const row = result.rows[0]
  return { businessId: row.business_id, outletId: row.outlet_id, tableId: row.table_id, tableLabel: row.table_label }
}

async function handlePublicMenu(req: Request, res: Response, requestId: string) {
  const qr = await resolveQrToken(req.query.token)
  if (!qr) {
    res.status(404).json({ error: { code: 'NOT_FOUND', request_id: requestId } })
    return
  }
  const result = await getDatabasePool().query(
    `SELECT c.id AS category_id, c.name AS category_name, c.display_order,
            i.id, i.name, i.description, i.status, i.base_price_minor,
            i.currency, i.tax_rate_basis_points, i.is_featured
     FROM menu_categories c
     LEFT JOIN menu_items i ON i.category_id = c.id
     WHERE c.business_id = $1 AND c.outlet_id = $2 AND c.is_active = true
     ORDER BY c.display_order, i.name`,
    [qr.businessId, qr.outletId],
  )
  const categories = new Map<string, { id: string; name: string; items: unknown[] }>()
  for (const row of result.rows) {
    if (!categories.has(row.category_id)) {
      categories.set(row.category_id, { id: row.category_id, name: row.category_name, items: [] })
    }
    if (row.id) {
      categories.get(row.category_id)?.items.push({
        id: row.id,
        name: row.name,
        description: row.description,
        status: row.status,
        priceMinor: row.base_price_minor,
        currency: row.currency,
        taxRateBasisPoints: row.tax_rate_basis_points,
        featured: row.is_featured,
      })
    }
  }
  res.status(200).json({
    categories: [...categories.values()],
    table: { id: qr.tableId, label: qr.tableLabel },
    request_id: requestId,
  })
}

async function handlePublicQuote(req: Request, res: Response, requestId: string) {
  if (!isJsonObject(req.body)) {
    res.status(400).json({ error: { code: 'VALIDATION_ERROR', request_id: requestId } })
    return
  }
  const body = req.body as { token?: string; lines?: Array<{ itemId: string; quantity: number }> }
  if (!Array.isArray(body.lines) || body.lines.length === 0 || body.lines.length > 50
      || body.lines.some((line) => !line || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(line.itemId)
        || !Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > 50)) {
    res.status(400).json({ error: { code: 'VALIDATION_ERROR', request_id: requestId } })
    return
  }
  const qr = await resolveQrToken(body.token)
  if (!qr) {
    res.status(404).json({ error: { code: 'NOT_FOUND', request_id: requestId } })
    return
  }
  const itemIds = body.lines.map((line) => line.itemId)
  const items = await getDatabasePool().query(
    `SELECT id, name, base_price_minor, tax_rate_basis_points
     FROM menu_items
     WHERE business_id = $1 AND outlet_id = $2 AND status = 'AVAILABLE' AND id = ANY($3::uuid[])`,
    [qr.businessId, qr.outletId, itemIds],
  )
  const byId = new Map(items.rows.map((row) => [row.id, row]))
  let subtotal = 0
  let tax = 0
  const snapshotLines: Array<{ itemId: string; name: string; quantity: number; unitPriceMinor: number; taxMinor: number; lineTotalMinor: number }> = []
  for (const line of body.lines) {
    if (!Number.isInteger(line.quantity) || line.quantity <= 0) {
      res.status(400).json({ error: { code: 'VALIDATION_ERROR', request_id: requestId } })
      return
    }
    const item = byId.get(line.itemId)
    if (!item) {
      res.status(404).json({ error: { code: 'ITEM_UNAVAILABLE', request_id: requestId } })
      return
    }
    const lineSubtotal = item.base_price_minor * line.quantity
    if (!Number.isSafeInteger(lineSubtotal) || subtotal + lineSubtotal > 2_147_483_647) {
      res.status(400).json({ error: { code: 'VALIDATION_ERROR', request_id: requestId } })
      return
    }
    const lineTax = calculateTaxMinor(lineSubtotal, item.tax_rate_basis_points)
    if (lineTax === null) {
      res.status(400).json({ error: { code: 'VALIDATION_ERROR', request_id: requestId } })
      return
    }
    subtotal += lineSubtotal
    tax += lineTax
    snapshotLines.push({
      itemId: item.id,
      name: item.name,
      quantity: line.quantity,
      unitPriceMinor: item.base_price_minor,
      taxMinor: lineTax,
      lineTotalMinor: lineSubtotal + lineTax,
    })
  }
  if (tax > 2_147_483_647 || subtotal + tax > 2_147_483_647) {
    res.status(400).json({ error: { code: 'VALIDATION_ERROR', request_id: requestId } })
    return
  }
  const quote = await getDatabasePool().query(
    `INSERT INTO price_quotes
       (business_id, outlet_id, table_id, expires_at, subtotal_minor, tax_minor, total_minor, snapshot)
     VALUES ($1, $2, $3, now() + interval '5 minutes', $4, $5, $6, $7::jsonb)
     RETURNING id, expires_at`,
    [qr.businessId, qr.outletId, qr.tableId, subtotal, tax, subtotal + tax, JSON.stringify({ lines: snapshotLines })],
  )
  res.status(201).json({
    quoteId: quote.rows[0].id,
    expiresAt: quote.rows[0].expires_at,
    subtotalMinor: subtotal,
    taxMinor: tax,
    totalMinor: subtotal + tax,
    request_id: requestId,
  })
}

async function handlePublicOrderCreate(req: Request, res: Response, requestId: string) {
  if (!isJsonObject(req.body)) {
    res.status(400).json({ error: { code: 'VALIDATION_ERROR', request_id: requestId } })
    return
  }
  const body = req.body as { token?: string; quoteId?: string; idempotencyKey?: string; note?: string }
  if (!body.quoteId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.quoteId)
      || !body.idempotencyKey || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.idempotencyKey)
      || (body.note !== undefined && (typeof body.note !== 'string' || body.note.length > 500))) {
    res.status(400).json({ error: { code: 'VALIDATION_ERROR', request_id: requestId } })
    return
  }
  const qr = await resolveQrToken(body.token)
  if (!qr) {
    res.status(404).json({ error: { code: 'NOT_FOUND', request_id: requestId } })
    return
  }
  const client = await getDatabasePool().connect()
  try {
    await client.query('BEGIN')
    const activeToken = await client.query(
      `SELECT q.id
       FROM qr_tokens q
       JOIN tables t ON t.id = q.table_id AND t.outlet_id = q.outlet_id
       JOIN outlets o ON o.id = t.outlet_id AND o.business_id = t.business_id
       JOIN businesses b ON b.id = o.business_id
       WHERE q.token_hash = $1 AND q.status = 'ACTIVE'
         AND q.table_id = $2 AND q.outlet_id = $3
         AND t.status <> 'OUT_OF_SERVICE' AND o.status = 'active' AND b.status = 'active'
       FOR SHARE OF q, t, o, b`,
      [hashQrToken(body.token ?? ''), qr.tableId, qr.outletId],
    )
    if (activeToken.rowCount === 0) {
      await client.query('ROLLBACK')
      res.status(404).json({ error: { code: 'NOT_FOUND', request_id: requestId } })
      return
    }
    const duplicate = await client.query(
      `SELECT id, order_number, price_quote_id, outlet_id, table_id FROM orders
       WHERE business_id = $1 AND idempotency_key = $2`,
      [qr.businessId, body.idempotencyKey],
    )
    if (duplicate.rowCount) {
      if (duplicate.rows[0].price_quote_id !== body.quoteId || duplicate.rows[0].outlet_id !== qr.outletId
          || duplicate.rows[0].table_id !== qr.tableId) {
        await client.query('ROLLBACK')
        res.status(409).json({ error: { code: 'IDEMPOTENCY_KEY_REUSED', request_id: requestId } })
        return
      }
      await client.query('COMMIT')
      res.status(200).json({
        id: duplicate.rows[0].id,
        orderNumber: duplicate.rows[0].order_number,
        duplicate: true,
        request_id: requestId,
      })
      return
    }
    const quote = await client.query(
      `SELECT id, snapshot, subtotal_minor, tax_minor, total_minor, expires_at, status
       FROM price_quotes
       WHERE id = $1 AND business_id = $2 AND outlet_id = $3 AND table_id = $4
       FOR UPDATE`,
      [body.quoteId, qr.businessId, qr.outletId, qr.tableId],
    )
    if (quote.rowCount === 0) {
      await client.query('ROLLBACK')
      res.status(404).json({ error: { code: 'QUOTE_NOT_FOUND', request_id: requestId } })
      return
    }
    const quoteRow = quote.rows[0]
    if (quoteRow.status !== 'ACTIVE' || new Date(quoteRow.expires_at).getTime() <= Date.now()) {
      await client.query('ROLLBACK')
      res.status(409).json({ error: { code: 'QUOTE_EXPIRED', request_id: requestId } })
      return
    }
    const orderNumber = `FX-${Date.now().toString(36).toUpperCase()}-${randomUUID().slice(0, 6).toUpperCase()}`
    const order = await client.query(
      `INSERT INTO orders
         (business_id, outlet_id, table_id, order_number, channel, order_status,
          payment_status, kitchen_status, subtotal_minor, tax_minor, total_minor,
          price_quote_id, idempotency_key, note)
       VALUES ($1, $2, $3, $4, 'DINE_IN_QR', 'PLACED', 'UNPAID', 'NEW',
               $5, $6, $7, $8, $9, $10)
       RETURNING id, order_number`,
      [qr.businessId, qr.outletId, qr.tableId, orderNumber, quoteRow.subtotal_minor,
        quoteRow.tax_minor, quoteRow.total_minor, body.quoteId, body.idempotencyKey, body.note?.trim() ?? null],
    )
    const lines = quoteRow.snapshot.lines as Array<{
      itemId: string
      name: string
      quantity: number
      unitPriceMinor: number
      taxMinor: number
      lineTotalMinor: number
    }>
    for (const line of lines) {
      await client.query(
        `INSERT INTO order_lines
           (order_id, menu_item_id, name_snapshot, quantity, unit_price_minor, tax_minor, line_total_minor)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [order.rows[0].id, line.itemId, line.name, line.quantity, line.unitPriceMinor, line.taxMinor, line.lineTotalMinor],
      )
    }
    await client.query(
      `INSERT INTO kitchen_tickets (order_id, outlet_id, status) VALUES ($1, $2, 'NEW')`,
      [order.rows[0].id, qr.outletId],
    )
    await client.query(`UPDATE price_quotes SET status = 'CONFIRMED' WHERE id = $1`, [body.quoteId])
    await client.query(
      `INSERT INTO audit_events
         (business_id, outlet_id, action, entity_type, entity_id, request_id, metadata)
       VALUES ($1, $2, 'order.created', 'order', $3, $4, '{"source":"qr"}'::jsonb)`,
      [qr.businessId, qr.outletId, order.rows[0].id, requestId],
    )
    await client.query('COMMIT')
    res.status(201).json({
      id: order.rows[0].id,
      orderNumber: order.rows[0].order_number,
      request_id: requestId,
    })
  } catch {
    await client.query('ROLLBACK')
    res.status(503).json({ error: { code: 'SERVER_UNAVAILABLE', request_id: requestId } })
  } finally {
    client.release()
  }
}

async function handleMenuCreate(req: Request, res: Response, requestId: string) {
  const context = await getAccessContext(req, res, requestId)
  if (!context) return
  if (!requireRoles(context, res, requestId, ['Business owner', 'Outlet manager'])) return
  if (!isJsonObject(req.body)) {
    res.status(400).json({ error: { code: 'VALIDATION_ERROR', request_id: requestId } })
    return
  }
  const body = req.body as { name?: string; description?: string; categoryId?: string; priceMinor?: number }
  if (typeof body.name !== 'string' || !body.name.trim() || body.name.trim().length > 120
      || typeof body.categoryId !== 'string' || !isUuid(body.categoryId)
      || !Number.isSafeInteger(body.priceMinor) || (body.priceMinor ?? -1) < 0 || (body.priceMinor ?? 100_000_001) > 100_000_000
      || (body.description !== undefined && (typeof body.description !== 'string' || body.description.length > 1000))) {
    res.status(400).json({ error: { code: 'VALIDATION_ERROR', request_id: requestId } })
    return
  }
  const result = await getDatabasePool().query(
    `INSERT INTO menu_items
       (business_id, outlet_id, category_id, name, description, status, base_price_minor)
     SELECT $1, $2, id, $3, $4, 'AVAILABLE', $5
     FROM menu_categories WHERE id = $6 AND business_id = $1 AND outlet_id = $2
     RETURNING id`,
    [context.businessId, context.outletId, body.name.trim(), body.description?.trim() ?? '', body.priceMinor, body.categoryId],
  )
  if (result.rowCount === 0) {
    res.status(404).json({ error: { code: 'NOT_FOUND', request_id: requestId } })
    return
  }
  await audit(context, requestId, 'menu.item.created', 'menu_item', result.rows[0].id)
  res.status(201).json({ id: result.rows[0].id, request_id: requestId })
}

async function handleMenuUpdate(req: Request, res: Response, requestId: string, itemId: string | undefined) {
  const context = await getAccessContext(req, res, requestId)
  if (!context) return
  if (!isUuid(itemId)) {
    res.status(400).json({ error: { code: 'VALIDATION_ERROR', request_id: requestId } })
    return
  }
  if (!requireRoles(context, res, requestId, ['Business owner', 'Outlet manager'])) return
  if (!isJsonObject(req.body)) {
    res.status(400).json({ error: { code: 'VALIDATION_ERROR', request_id: requestId } })
    return
  }
  const body = req.body as { status?: string; priceMinor?: number; name?: string }
  if (body.status !== undefined && !['AVAILABLE', 'PAUSED', 'SOLD_OUT'].includes(body.status)) {
    res.status(400).json({ error: { code: 'VALIDATION_ERROR', request_id: requestId } })
    return
  }
  if ((body.priceMinor !== undefined
      && (!Number.isSafeInteger(body.priceMinor) || body.priceMinor < 0 || body.priceMinor > 100_000_000))
      || (body.name !== undefined && (typeof body.name !== 'string' || !body.name.trim() || body.name.trim().length > 120))
      || (body.status === undefined && body.priceMinor === undefined && body.name === undefined)) {
    res.status(400).json({ error: { code: 'VALIDATION_ERROR', request_id: requestId } })
    return
  }
  const result = await getDatabasePool().query(
    `UPDATE menu_items SET
       status = COALESCE($3, status),
       base_price_minor = CASE WHEN $4::integer IS NULL THEN base_price_minor ELSE $4::integer END,
       name = COALESCE($5, name),
       version = version + 1,
       updated_at = now()
     WHERE id = $1 AND business_id = $2 AND outlet_id = $6
       AND ($4::integer IS NULL OR $4::integer >= COALESCE(price_floor_minor, 0))
     RETURNING id`,
    [itemId, context.businessId, body.status ?? null, body.priceMinor ?? null, body.name ?? null, context.outletId],
  )
  if (result.rowCount === 0) {
    const existing = await getDatabasePool().query(
      `SELECT id FROM menu_items WHERE id = $1 AND business_id = $2 AND outlet_id = $3`,
      [itemId, context.businessId, context.outletId],
    )
    if (existing.rowCount) {
      res.status(409).json({ error: { code: 'PRICE_BELOW_FLOOR', request_id: requestId } })
      return
    }
    res.status(404).json({ error: { code: 'NOT_FOUND', request_id: requestId } })
    return
  }
  await audit(context, requestId, 'menu.item.updated', 'menu_item', itemId)
  res.status(200).json({ id: itemId, request_id: requestId })
}

async function handleTables(req: Request, res: Response, requestId: string) {
  const context = await getAccessContext(req, res, requestId)
  if (!context) return
  if (!requireRoles(context, res, requestId, ['Business owner', 'Outlet manager', 'Cashier'])) return
  const result = await getDatabasePool().query(
    `SELECT id, label, capacity, status FROM tables
     WHERE outlet_id = $1 AND business_id = $2 ORDER BY label`,
    [context.outletId, context.businessId],
  )
  res.status(200).json({ tables: result.rows, request_id: requestId })
}

async function handleTableQrIssue(req: Request, res: Response, requestId: string, tableId: string | undefined) {
  const context = await getAccessContext(req, res, requestId)
  if (!context) return
  if (!isUuid(tableId)) {
    res.status(400).json({ error: { code: 'VALIDATION_ERROR', request_id: requestId } })
    return
  }
  if (!requireRoles(context, res, requestId, ['Business owner', 'Outlet manager'])) return
  const token = randomBytes(32).toString('base64url')
  const client = await getDatabasePool().connect()
  try {
    await client.query('BEGIN')
    const table = await client.query(
      `SELECT id FROM tables WHERE id = $1 AND business_id = $2 AND outlet_id = $3 FOR UPDATE`,
      [tableId, context.businessId, context.outletId],
    )
    if (table.rowCount === 0) {
      await client.query('ROLLBACK')
      res.status(404).json({ error: { code: 'NOT_FOUND', request_id: requestId } })
      return
    }
    await client.query(
      `UPDATE qr_tokens SET status = 'REVOKED', revoked_at = now()
       WHERE table_id = $1 AND outlet_id = $2 AND status = 'ACTIVE'`,
      [tableId, context.outletId],
    )
    const inserted = await client.query(
      `INSERT INTO qr_tokens (outlet_id, table_id, token_hash, created_by)
       VALUES ($1, $2, $3, $4) RETURNING id`,
      [context.outletId, tableId, hashQrToken(token), context.userId],
    )
    await client.query(
      `INSERT INTO audit_events
         (actor_user_id, business_id, outlet_id, action, entity_type, entity_id, request_id)
       VALUES ($1, $2, $3, 'table.qr.issued', 'qr_token', $4, $5)`,
      [context.userId, context.businessId, context.outletId, inserted.rows[0].id, requestId],
    )
    await client.query('COMMIT')
    res.status(201).json({ path: `/qr/${token}`, request_id: requestId })
  } catch {
    await client.query('ROLLBACK')
    res.status(503).json({ error: { code: 'SERVER_UNAVAILABLE', request_id: requestId } })
  } finally {
    client.release()
  }
}

async function handleTableQrRevoke(req: Request, res: Response, requestId: string, tableId: string | undefined) {
  const context = await getAccessContext(req, res, requestId)
  if (!context) return
  if (!isUuid(tableId)) {
    res.status(400).json({ error: { code: 'VALIDATION_ERROR', request_id: requestId } })
    return
  }
  if (!requireRoles(context, res, requestId, ['Business owner', 'Outlet manager'])) return
  const client = await getDatabasePool().connect()
  try {
    await client.query('BEGIN')
    const table = await client.query(
      `SELECT id FROM tables WHERE id = $1 AND business_id = $2 AND outlet_id = $3 FOR UPDATE`,
      [tableId, context.businessId, context.outletId],
    )
    if (table.rowCount === 0) {
      await client.query('ROLLBACK')
      res.status(404).json({ error: { code: 'NOT_FOUND', request_id: requestId } })
      return
    }
    const result = await client.query(
      `UPDATE qr_tokens q SET status = 'REVOKED', revoked_at = now()
       FROM tables t
       WHERE q.table_id = t.id AND q.outlet_id = t.outlet_id
         AND t.id = $1 AND t.business_id = $2 AND t.outlet_id = $3 AND q.status = 'ACTIVE'
       RETURNING q.id`,
      [tableId, context.businessId, context.outletId],
    )
    if (result.rowCount === 0) {
      await client.query('ROLLBACK')
      res.status(404).json({ error: { code: 'ACTIVE_QR_NOT_FOUND', request_id: requestId } })
      return
    }
    await client.query(
      `INSERT INTO audit_events
         (actor_user_id, business_id, outlet_id, action, entity_type, entity_id, request_id)
       VALUES ($1, $2, $3, 'table.qr.revoked', 'table', $4, $5)`,
      [context.userId, context.businessId, context.outletId, tableId, requestId],
    )
    await client.query('COMMIT')
    res.status(200).json({ revoked: result.rowCount, request_id: requestId })
  } catch {
    await client.query('ROLLBACK')
    res.status(503).json({ error: { code: 'SERVER_UNAVAILABLE', request_id: requestId } })
  } finally {
    client.release()
  }
}

async function handleTableUpdate(req: Request, res: Response, requestId: string, tableId: string | undefined) {
  const context = await getAccessContext(req, res, requestId)
  if (!context) return
  if (!isUuid(tableId)) {
    res.status(400).json({ error: { code: 'VALIDATION_ERROR', request_id: requestId } })
    return
  }
  if (!requireRoles(context, res, requestId, ['Business owner', 'Outlet manager', 'Cashier'])) return
  if (!isJsonObject(req.body)) {
    res.status(400).json({ error: { code: 'VALIDATION_ERROR', request_id: requestId } })
    return
  }
  const body = req.body as { status?: string }
  const statuses = context.role === 'Cashier'
    ? ['AVAILABLE', 'OCCUPIED']
    : ['AVAILABLE', 'OCCUPIED', 'NEEDS_CLEANING', 'OUT_OF_SERVICE']
  if (!body.status || !statuses.includes(body.status)) {
    res.status(400).json({ error: { code: 'VALIDATION_ERROR', request_id: requestId } })
    return
  }
  const result = await getDatabasePool().query(
    `UPDATE tables SET status = $3 WHERE id = $1 AND outlet_id = $2 AND business_id = $4 RETURNING id`,
    [tableId, context.outletId, body.status, context.businessId],
  )
  if (result.rowCount === 0) {
    res.status(404).json({ error: { code: 'NOT_FOUND', request_id: requestId } })
    return
  }
  await audit(context, requestId, 'table.status.updated', 'table', tableId)
  res.status(200).json({ id: tableId, status: body.status, request_id: requestId })
}

async function handleQuote(req: Request, res: Response, requestId: string) {
  const context = await getAccessContext(req, res, requestId)
  if (!context) return
  if (!requireRoles(context, res, requestId, ['Business owner', 'Outlet manager', 'Cashier'])) return
  if (!isJsonObject(req.body)) {
    res.status(400).json({ error: { code: 'VALIDATION_ERROR', request_id: requestId } })
    return
  }
  const body = req.body as { tableId?: string; lines?: Array<{ itemId: string; quantity: number }> }
  if (!Array.isArray(body.lines) || body.lines.length === 0 || body.lines.length > 50
      || body.lines.some((line) => !line || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(line.itemId)
        || !Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > 50)) {
    res.status(400).json({ error: { code: 'VALIDATION_ERROR', request_id: requestId } })
    return
  }
  if (body.tableId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.tableId)) {
    res.status(400).json({ error: { code: 'VALIDATION_ERROR', request_id: requestId } })
    return
  }
  if (body.tableId) {
    const table = await getDatabasePool().query(
      `SELECT id FROM tables WHERE id = $1 AND business_id = $2 AND outlet_id = $3`,
      [body.tableId, context.businessId, context.outletId],
    )
    if (table.rowCount === 0) {
      res.status(404).json({ error: { code: 'NOT_FOUND', request_id: requestId } })
      return
    }
  }

  const itemIds = body.lines.map((line) => line.itemId)
  const items = await getDatabasePool().query(
    `SELECT id, name, base_price_minor, tax_rate_basis_points
     FROM menu_items
     WHERE business_id = $1 AND outlet_id = $2 AND status = 'AVAILABLE' AND id = ANY($3::uuid[])`,
    [context.businessId, context.outletId, itemIds],
  )
  const byId = new Map(items.rows.map((row) => [row.id, row]))
  let subtotal = 0
  let tax = 0
  const snapshotLines: Array<{ itemId: string; name: string; quantity: number; unitPriceMinor: number; taxMinor: number; lineTotalMinor: number }> = []
  for (const line of body.lines) {
    if (!Number.isInteger(line.quantity) || line.quantity <= 0) {
      res.status(400).json({ error: { code: 'VALIDATION_ERROR', request_id: requestId } })
      return
    }
    const item = byId.get(line.itemId)
    if (!item) {
      res.status(404).json({ error: { code: 'ITEM_UNAVAILABLE', request_id: requestId } })
      return
    }
    const lineSubtotal = item.base_price_minor * line.quantity
    if (!Number.isSafeInteger(lineSubtotal) || subtotal + lineSubtotal > 2_147_483_647) {
      res.status(400).json({ error: { code: 'VALIDATION_ERROR', request_id: requestId } })
      return
    }
    const lineTax = calculateTaxMinor(lineSubtotal, item.tax_rate_basis_points)
    if (lineTax === null) {
      res.status(400).json({ error: { code: 'VALIDATION_ERROR', request_id: requestId } })
      return
    }
    subtotal += lineSubtotal
    tax += lineTax
    snapshotLines.push({
      itemId: item.id,
      name: item.name,
      quantity: line.quantity,
      unitPriceMinor: item.base_price_minor,
      taxMinor: lineTax,
      lineTotalMinor: lineSubtotal + lineTax,
    })
  }
  if (tax > 2_147_483_647 || subtotal + tax > 2_147_483_647) {
    res.status(400).json({ error: { code: 'VALIDATION_ERROR', request_id: requestId } })
    return
  }

  const quote = await getDatabasePool().query(
    `INSERT INTO price_quotes
       (business_id, outlet_id, table_id, expires_at, subtotal_minor, tax_minor, total_minor, snapshot)
     VALUES ($1, $2, $3, now() + interval '5 minutes', $4, $5, $6, $7::jsonb)
     RETURNING id, expires_at`,
    [context.businessId, context.outletId, body.tableId ?? null, subtotal, tax, subtotal + tax, JSON.stringify({ lines: snapshotLines })],
  )
  await audit(context, requestId, 'quote.created', 'price_quote', quote.rows[0].id)
  res.status(201).json({
    quoteId: quote.rows[0].id,
    expiresAt: quote.rows[0].expires_at,
    subtotalMinor: subtotal,
    taxMinor: tax,
    totalMinor: subtotal + tax,
    request_id: requestId,
  })
}

async function handleOrders(req: Request, res: Response, requestId: string) {
  const context = await getAccessContext(req, res, requestId)
  if (!context) return
  if (!requireRoles(context, res, requestId, ['Business owner', 'Outlet manager', 'Cashier'])) return
  const result = await getDatabasePool().query(
    `SELECT o.id, o.order_number, o.channel, o.order_status,
            CASE WHEN $3 = 'Cashier' THEN NULL ELSE o.payment_status END AS payment_status,
            o.kitchen_status,
            CASE WHEN $3 = 'Cashier' THEN NULL ELSE o.total_minor END AS total_minor,
            CASE WHEN $3 = 'Cashier'
              THEN GREATEST(o.total_minor - COALESCE(tenders.settled_minor, 0), 0)::integer
              ELSE NULL
            END AS amount_due_minor,
            o.table_id, o.note, o.created_at
     FROM orders o
     LEFT JOIN LATERAL (
       SELECT SUM(amount_minor) AS settled_minor
       FROM payment_allocations
       WHERE order_id = o.id AND allocation_state = 'SETTLED'
     ) tenders ON true
     WHERE o.business_id = $1 AND o.outlet_id = $2
     ORDER BY o.created_at DESC LIMIT 100`,
    [context.businessId, context.outletId, context.role],
  )
  res.status(200).json({ orders: result.rows, request_id: requestId })
}

async function handleOrderCreate(req: Request, res: Response, requestId: string) {
  const context = await getAccessContext(req, res, requestId)
  if (!context) return
  if (!requireRoles(context, res, requestId, ['Business owner', 'Outlet manager', 'Cashier'])) return
  if (!isJsonObject(req.body)) {
    res.status(400).json({ error: { code: 'VALIDATION_ERROR', request_id: requestId } })
    return
  }
  const body = req.body as { quoteId?: string; channel?: string; tableId?: string; note?: string; idempotencyKey?: string }
  if (!body.quoteId || !body.channel || !['COUNTER', 'TAKEAWAY', 'DINE_IN_QR'].includes(body.channel)) {
    res.status(400).json({ error: { code: 'VALIDATION_ERROR', request_id: requestId } })
    return
  }
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.quoteId)
      || !body.idempotencyKey || !/^[0-9a-f-]{36}$/i.test(body.idempotencyKey)
      || (body.note !== undefined && (typeof body.note !== 'string' || body.note.length > 500))) {
    res.status(400).json({ error: { code: 'VALIDATION_ERROR', request_id: requestId } })
    return
  }

  const pool = getDatabasePool()
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    if (body.idempotencyKey) {
      const duplicate = await client.query(
          `SELECT id, order_number, price_quote_id, outlet_id FROM orders WHERE business_id = $1 AND idempotency_key = $2`,
        [context.businessId, body.idempotencyKey],
      )
      if ((duplicate.rowCount ?? 0) > 0) {
        if (duplicate.rows[0].price_quote_id !== body.quoteId || duplicate.rows[0].outlet_id !== context.outletId) {
          await client.query('ROLLBACK')
          res.status(409).json({ error: { code: 'IDEMPOTENCY_KEY_REUSED', request_id: requestId } })
          return
        }
        await client.query('ROLLBACK')
        res.status(200).json({ id: duplicate.rows[0].id, orderNumber: duplicate.rows[0].order_number, duplicate: true, request_id: requestId })
        return
      }
    }
    const quote = await client.query(
      `      SELECT id, table_id, snapshot, subtotal_minor, tax_minor, total_minor, expires_at, status
       FROM price_quotes WHERE id = $1 AND business_id = $2 AND outlet_id = $3 FOR UPDATE`,
      [body.quoteId, context.businessId, context.outletId],
    )
    if (quote.rowCount === 0) {
      await client.query('ROLLBACK')
      res.status(404).json({ error: { code: 'QUOTE_EXPIRED', request_id: requestId } })
      return
    }
    const quoteRow = quote.rows[0]
    if (quoteRow.status !== 'ACTIVE' || new Date(quoteRow.expires_at).getTime() <= Date.now()) {
      await client.query('ROLLBACK')
      res.status(409).json({ error: { code: 'QUOTE_EXPIRED', request_id: requestId } })
      return
    }
    if ((body.tableId && body.tableId !== quoteRow.table_id)
        || (body.channel === 'DINE_IN_QR' && !quoteRow.table_id)
        || (body.channel !== 'DINE_IN_QR' && quoteRow.table_id)) {
      await client.query('ROLLBACK')
      res.status(409).json({ error: { code: 'QUOTE_CONTEXT_MISMATCH', request_id: requestId } })
      return
    }
    const orderNumber = `FX-${Date.now().toString(36).toUpperCase()}-${randomUUID().slice(0, 6).toUpperCase()}`
    const order = await client.query(
      `INSERT INTO orders
         (business_id, outlet_id, table_id, created_by_user_id, order_number, channel,
          order_status, payment_status, kitchen_status, subtotal_minor, tax_minor, total_minor,
          price_quote_id, idempotency_key, note)
       VALUES ($1, $2, $3, $4, $5, $6, 'PLACED', 'UNPAID', 'NEW',
               $7, $8, $9, $10, $11, $12)
       RETURNING id, order_number`,
      [context.businessId, context.outletId, quoteRow.table_id, context.userId, orderNumber, body.channel,
       quoteRow.subtotal_minor, quoteRow.tax_minor, quoteRow.total_minor, body.quoteId, body.idempotencyKey ?? null, body.note?.trim() ?? null],
    )
    const snapshotLines = quoteRow.snapshot.lines as Array<{ itemId: string; name: string; quantity: number; unitPriceMinor: number; taxMinor: number; lineTotalMinor: number }>
    for (const line of snapshotLines) {
      await client.query(
        `INSERT INTO order_lines
           (order_id, menu_item_id, name_snapshot, quantity, unit_price_minor, tax_minor, line_total_minor)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [order.rows[0].id, line.itemId, line.name, line.quantity, line.unitPriceMinor, line.taxMinor, line.lineTotalMinor],
      )
    }
    await client.query(
      `INSERT INTO kitchen_tickets (order_id, outlet_id, status) VALUES ($1, $2, 'NEW')`,
      [order.rows[0].id, context.outletId],
    )
    await client.query(`UPDATE price_quotes SET status = 'CONFIRMED' WHERE id = $1`, [body.quoteId])
    await client.query(
      `INSERT INTO audit_events
         (actor_user_id, business_id, outlet_id, action, entity_type, entity_id, request_id)
       VALUES ($1, $2, $3, 'order.created', 'order', $4, $5)`,
      [context.userId, context.businessId, context.outletId, order.rows[0].id, requestId],
    )
    await client.query('COMMIT')
    res.status(201).json({ id: order.rows[0].id, orderNumber: order.rows[0].order_number, request_id: requestId })
  } catch {
    await client.query('ROLLBACK')
    res.status(503).json({ error: { code: 'SERVER_UNAVAILABLE', request_id: requestId } })
  } finally {
    client.release()
  }
}

async function handleTender(req: Request, res: Response, requestId: string, orderId: string | undefined) {
  const context = await getAccessContext(req, res, requestId)
  if (!context) return
  if (!isUuid(orderId)) {
    res.status(400).json({ error: { code: 'VALIDATION_ERROR', request_id: requestId } })
    return
  }
  if (!requireRoles(context, res, requestId, ['Business owner', 'Outlet manager', 'Cashier'])) return
  if (!isJsonObject(req.body)) {
    res.status(400).json({ error: { code: 'VALIDATION_ERROR', request_id: requestId } })
    return
  }
  const body = req.body as { tenderType?: string; amountMinor?: number; externalReference?: string; idempotencyKey?: string }
  if (body.tenderType !== 'CASH') {
    res.status(409).json({ error: { code: 'PAYMENT_METHOD_NOT_ENABLED', request_id: requestId } })
    return
  }
  if (!Number.isSafeInteger(body.amountMinor)
      || (body.amountMinor ?? 0) <= 0 || (body.amountMinor ?? 0) > 2_147_483_647
      || !body.idempotencyKey || !/^[0-9a-f-]{36}$/i.test(body.idempotencyKey)
      || (body.externalReference !== undefined && (typeof body.externalReference !== 'string' || body.externalReference.length > 120))) {
    res.status(400).json({ error: { code: 'VALIDATION_ERROR', request_id: requestId } })
    return
  }
  const pool = getDatabasePool()
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const order = await client.query(
      `SELECT id, total_minor, payment_status, order_status, kitchen_status
       FROM orders WHERE id = $1 AND business_id = $2 AND outlet_id = $3 FOR UPDATE`,
      [orderId, context.businessId, context.outletId],
    )
    if (order.rowCount === 0) {
      await client.query('ROLLBACK')
      res.status(404).json({ error: { code: 'NOT_FOUND', request_id: requestId } })
      return
    }
    const existing = await client.query(
      `SELECT id, amount_minor, tender_type FROM payment_allocations WHERE order_id = $1 AND idempotency_key = $2`,
      [orderId, body.idempotencyKey],
    )
    if (existing.rowCount) {
      if (Number(existing.rows[0].amount_minor) !== body.amountMinor
          || existing.rows[0].tender_type !== body.tenderType) {
        await client.query('ROLLBACK')
        res.status(409).json({ error: { code: 'IDEMPOTENCY_KEY_REUSED', request_id: requestId } })
        return
      }
      const settled = await client.query(
        `SELECT COALESCE(SUM(amount_minor), 0) AS settled
         FROM payment_allocations WHERE order_id = $1 AND allocation_state = 'SETTLED'`,
        [orderId],
      )
      await client.query('COMMIT')
      res.status(200).json({ orderId, settledMinor: Number(settled.rows[0].settled), duplicate: true, request_id: requestId })
      return
    }
    if (order.rows[0].payment_status === 'SETTLED' || order.rows[0].payment_status === 'REFUNDED'
        || ['CANCELLED', 'REFUNDED', 'REFUND_PENDING', 'COMPLETED'].includes(order.rows[0].order_status)) {
      await client.query('ROLLBACK')
      res.status(409).json({ error: { code: 'ORDER_NOT_PAYABLE', request_id: requestId } })
      return
    }
    const settled = await client.query(
      `SELECT COALESCE(SUM(amount_minor), 0) AS settled FROM payment_allocations
       WHERE order_id = $1 AND allocation_state = 'SETTLED'`,
      [orderId],
    )
    const nextTotal = Number(settled.rows[0].settled) + body.amountMinor!
    if (nextTotal > order.rows[0].total_minor) {
      await client.query('ROLLBACK')
      res.status(409).json({ error: { code: 'VALIDATION_ERROR', request_id: requestId } })
      return
    }
    await client.query(
      `INSERT INTO payment_allocations
         (order_id, tender_type, amount_minor, external_reference, actor_user_id, idempotency_key)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [orderId, body.tenderType, body.amountMinor, body.externalReference ?? null, context.userId, body.idempotencyKey],
    )
    if (nextTotal === order.rows[0].total_minor) {
      await client.query(
        `UPDATE orders
         SET payment_status = 'SETTLED',
             order_status = CASE WHEN kitchen_status = 'SERVED' THEN 'COMPLETED' ELSE order_status END,
             updated_at = now()
         WHERE id = $1`,
        [orderId],
      )
    }
    await client.query(
      `INSERT INTO audit_events
         (actor_user_id, business_id, outlet_id, action, entity_type, entity_id, request_id)
       VALUES ($1, $2, $3, 'payment.tender.recorded', 'payment_allocation', $4, $5)`,
      [context.userId, context.businessId, context.outletId, orderId, requestId],
    )
    await client.query('COMMIT')
    res.status(201).json({ orderId, settledMinor: nextTotal, request_id: requestId })
  } catch {
    await client.query('ROLLBACK')
    res.status(503).json({ error: { code: 'SERVER_UNAVAILABLE', request_id: requestId } })
  } finally {
    client.release()
  }
}

async function handleKds(req: Request, res: Response, requestId: string) {
  const context = await getAccessContext(req, res, requestId)
  if (!context) return
  if (!requireRoles(context, res, requestId, ['Business owner', 'Outlet manager', 'Cashier', 'Kitchen staff'])) return
  const result = await getDatabasePool().query(
    `SELECT t.id, t.status, t.station_name, t.created_at,
            o.order_number, o.channel, o.table_id, o.note,
            COALESCE(json_agg(json_build_object(
              'name', l.name_snapshot, 'quantity', l.quantity
            ) ORDER BY l.id) FILTER (WHERE l.id IS NOT NULL), '[]'::json) AS items
     FROM kitchen_tickets t
     JOIN orders o ON o.id = t.order_id
     LEFT JOIN order_lines l ON l.order_id = o.id
     WHERE t.outlet_id = $1
     GROUP BY t.id, o.order_number, o.channel, o.table_id, o.note
     ORDER BY t.created_at DESC`,
    [context.outletId],
  )
  res.status(200).json({ tickets: result.rows, request_id: requestId })
}

async function handleKdsTransition(req: Request, res: Response, requestId: string, ticketId: string | undefined) {
  const context = await getAccessContext(req, res, requestId)
  if (!context) return
  if (!isUuid(ticketId)) {
    res.status(400).json({ error: { code: 'VALIDATION_ERROR', request_id: requestId } })
    return
  }
  if (!requireRoles(context, res, requestId, ['Business owner', 'Outlet manager', 'Kitchen staff'])) return
  if (!isJsonObject(req.body)) {
    res.status(400).json({ error: { code: 'VALIDATION_ERROR', request_id: requestId } })
    return
  }
  const body = req.body as { status?: string }
  if (!body.status || !['ACCEPTED', 'PREPARING', 'READY', 'SERVED', 'CANCELLED'].includes(body.status)) {
    res.status(400).json({ error: { code: 'VALIDATION_ERROR', request_id: requestId } })
    return
  }
  const pool = getDatabasePool()
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const ticket = await client.query(
      `SELECT id, status, order_id FROM kitchen_tickets WHERE id = $1 AND outlet_id = $2`,
      [ticketId, context.outletId],
    )
    if (ticket.rowCount === 0) {
      await client.query('ROLLBACK')
      res.status(404).json({ error: { code: 'NOT_FOUND', request_id: requestId } })
      return
    }
    if (!isAllowedKitchenTransition(ticket.rows[0].status, body.status)) {
      await client.query('ROLLBACK')
      res.status(409).json({ error: { code: 'INVALID_STATE_TRANSITION', request_id: requestId } })
      return
    }
    await client.query(
      `UPDATE kitchen_tickets SET status = $2, updated_at = now() WHERE id = $1`,
      [ticketId, body.status],
    )
    await client.query(
      `INSERT INTO kitchen_events (ticket_id, from_status, to_status, actor_user_id, request_id)
       VALUES ($1, $2, $3, $4, $5)`,
      [ticketId, ticket.rows[0].status, body.status, context.userId, requestId],
    )
    await client.query(
      `UPDATE orders
       SET kitchen_status = $2,
           order_status = CASE
             WHEN $2 = 'ACCEPTED' THEN 'ACCEPTED'
             WHEN $2 = 'PREPARING' THEN 'PREPARING'
             WHEN $2 = 'READY' THEN 'READY'
             WHEN $2 = 'SERVED' AND payment_status = 'SETTLED' THEN 'COMPLETED'
             WHEN $2 = 'SERVED' THEN 'SERVED'
             WHEN $2 = 'CANCELLED' THEN 'CANCELLED'
             ELSE order_status
           END,
           updated_at = now()
       WHERE id = $1`,
      [ticket.rows[0].order_id, body.status],
    )
    await client.query(
      `INSERT INTO audit_events
         (actor_user_id, business_id, outlet_id, action, entity_type, entity_id, request_id)
       VALUES ($1, $2, $3, 'kds.ticket.transitioned', 'kitchen_ticket', $4, $5)`,
      [context.userId, context.businessId, context.outletId, ticketId, requestId],
    )
    await client.query('COMMIT')
    res.status(200).json({ id: ticketId, status: body.status, request_id: requestId })
  } catch {
    await client.query('ROLLBACK')
    res.status(503).json({ error: { code: 'SERVER_UNAVAILABLE', request_id: requestId } })
  } finally {
    client.release()
  }
}

async function handleReportSummary(req: Request, res: Response, requestId: string) {
  const context = await getAccessContext(req, res, requestId)
  if (!context) return
  if (!requireRoles(context, res, requestId, ['Business owner', 'Outlet manager'])) return
  const result = await getDatabasePool().query(
    `SELECT
       COUNT(*)::int AS order_count,
       COALESCE(SUM(total_minor) FILTER (WHERE payment_status = 'SETTLED'), 0)::bigint AS settled_minor,
       COUNT(*) FILTER (WHERE kitchen_status IN ('NEW', 'ACCEPTED', 'PREPARING'))::int AS active_kitchen,
       COUNT(*) FILTER (WHERE payment_status = 'UNPAID')::int AS unpaid_count
     FROM orders WHERE business_id = $1 AND outlet_id = $2
       AND created_at >= now() - interval '24 hours'`,
    [context.businessId, context.outletId],
  )
  res.status(200).json({ summary: result.rows[0], request_id: requestId })
}

async function handleAudit(req: Request, res: Response, requestId: string) {
  const context = await getAccessContext(req, res, requestId)
  if (!context) return
  if (!requireRoles(context, res, requestId, ['Business owner'])) return
  const result = await getDatabasePool().query(
    `SELECT action, entity_type, entity_id, request_id, created_at
     FROM audit_events
     WHERE business_id = $1 AND outlet_id = $2
     ORDER BY created_at DESC LIMIT 100`,
    [context.businessId, context.outletId],
  )
  res.status(200).json({ events: result.rows, request_id: requestId })
}

export const api = onRequest(async (req, res) => {
  const requestId = randomUUID()
  const requestPath = req.path.replace(/^\/api(?=\/|$)/, '')

  if (requestPath === '/health') {
    res.status(200).json({ status: 'OK', request_id: requestId })
  } else if (requestPath === '/public/menu' && req.method === 'GET') {
    if (allowPublicRequest(req, res, requestId)) await handlePublicMenu(req, res, requestId)
  } else if (requestPath === '/public/quotes' && req.method === 'POST') {
    if (allowPublicRequest(req, res, requestId)) await handlePublicQuote(req, res, requestId)
  } else if (requestPath === '/public/orders' && req.method === 'POST') {
    if (allowPublicRequest(req, res, requestId)) await handlePublicOrderCreate(req, res, requestId)
  } else if (requestPath === '/me') {
    await handleMe(req, res, requestId)
  } else if (requestPath === '/menu' && req.method === 'GET') {
    await handleMenu(req, res, requestId)
  } else if (requestPath === '/tables' && req.method === 'GET') {
    await handleTables(req, res, requestId)
  } else if (/^\/tables\/[^/]+\/qr$/.test(requestPath) && req.method === 'POST') {
    await handleTableQrIssue(req, res, requestId, requestPath.split('/').at(-2))
  } else if (/^\/tables\/[^/]+\/qr\/revoke$/.test(requestPath) && req.method === 'POST') {
    await handleTableQrRevoke(req, res, requestId, requestPath.split('/').at(-3))
  } else if (/^\/tables\/[^/]+$/.test(requestPath) && req.method === 'PATCH') {
    await handleTableUpdate(req, res, requestId, requestPath.split('/').at(-1))
  } else if (requestPath === '/menu/items' && req.method === 'POST') {
    await handleMenuCreate(req, res, requestId)
  } else if (/^\/menu\/items\/[^/]+$/.test(requestPath) && req.method === 'PATCH') {
    await handleMenuUpdate(req, res, requestId, requestPath.split('/').at(-1))
  } else if (requestPath === '/quotes' && req.method === 'POST') {
    await handleQuote(req, res, requestId)
  } else if (requestPath === '/orders' && req.method === 'GET') {
    await handleOrders(req, res, requestId)
  } else if (requestPath === '/orders' && req.method === 'POST') {
    await handleOrderCreate(req, res, requestId)
  } else if (/^\/orders\/[^/]+\/tenders$/.test(requestPath) && req.method === 'POST') {
    await handleTender(req, res, requestId, requestPath.split('/').at(-2))
  } else if (requestPath === '/kds/tickets' && req.method === 'GET') {
    await handleKds(req, res, requestId)
  } else if (/^\/kds\/tickets\/[^/]+\/transitions$/.test(requestPath) && req.method === 'POST') {
    await handleKdsTransition(req, res, requestId, requestPath.split('/').at(-2))
  } else if (requestPath === '/reports/summary' && req.method === 'GET') {
    await handleReportSummary(req, res, requestId)
  } else if (requestPath === '/audit' && req.method === 'GET') {
    await handleAudit(req, res, requestId)
  } else {
    res.status(404).json({ error: { code: 'NOT_FOUND', request_id: requestId } })
  }
})
