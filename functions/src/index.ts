import { getAuth } from 'firebase-admin/auth'
import { initializeApp } from 'firebase-admin/app'
import { onRequest } from 'firebase-functions/v2/https'
import type { Request, Response } from 'express'
import type { Pool, PoolClient } from 'pg'
import { randomUUID } from 'node:crypto'
import { assertRuntimeDatabaseRole, getDatabasePool } from './database'
import { addonInput, calculateOutletTaxMinor, cancelRefusal, cashierTicket, categoryNameInput, changedFields, chooseAddons, cleanReason, daySummaryQuery, isAllowedKitchenTransition, isDay, isOrderPlace, isUuid, kitchenTicketsQuery, menuItemInput, type Addon } from './domain'
import {
  ACTIONS,
  authorizeStaffEndpoint,
  hasAction,
  isPublicQrRoutesEnabled,
  isWithinAccessScope,
  resolveActiveMemberships,
  ROLE_PERMISSIONS,
  type PilotRole,
} from './authorization'

const projectId = process.env.GCLOUD_PROJECT ?? 'demo-bros-cafe'
if (!projectId.startsWith('demo-') || !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
  throw new Error('Functions must run with the local Firebase Auth emulator and a demo project.')
}

initializeApp({ projectId })

const runtimeDatabaseGuard = assertRuntimeDatabaseRole()
  .then(() => null)
  .catch(() => new Error('Runtime database role guard failed.'))

interface AccessContext {
  userId: string
  membershipId: string
  uid: string
  email: string
  businessId: string
  outletId: string
  outletName: string | null
  role: PilotRole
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

async function getAccessContext(req: Request, res: Response, requestId: string): Promise<AccessContext | null> {
  const token = bearerToken(req)
  if (!token) {
    res.status(401).json({ error: { code: 'UNAUTHENTICATED', request_id: requestId } })
    return null
  }

  const requestPath = req.path.replace(/^\/api(?=\/|$)/, '')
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
    const result = await getDatabasePool().query(
      `SELECT u.id AS user_id, u.email, m.id AS membership_id, m.role, m.business_id,
              o.id AS outlet_id, o.name AS outlet_name
       FROM users u
       JOIN memberships m ON m.user_id = u.id
       LEFT JOIN LATERAL (
         SELECT active_outlet.id, active_outlet.name
         FROM outlets active_outlet
         WHERE active_outlet.business_id = m.business_id
           AND active_outlet.status = 'active'
           AND (m.outlet_id IS NULL OR active_outlet.id = m.outlet_id)
         ORDER BY active_outlet.created_at LIMIT 1
       ) o ON true
       WHERE u.auth_provider = 'firebase'
         AND u.auth_subject = $1
         AND u.status = 'active'
         AND m.status = 'active'
       ORDER BY m.created_at`,
      [identity.uid],
    )

    const resolution = resolveActiveMemberships(result.rows.map((row) => ({
      userId: row.user_id,
      membershipId: row.membership_id,
      uid: identity.uid,
      email: row.email,
      role: row.role,
      businessId: row.business_id,
      outletId: row.outlet_id,
      outletName: row.outlet_name,
    })))

    if (!resolution.ok) {
      const messages = {
        FORBIDDEN: 'No active staff membership was found.',
        MULTIPLE_ACTIVE_MEMBERSHIPS: 'More than one active staff membership exists. Ask an owner to resolve the duplicate memberships.',
        ROLE_NOT_IN_PILOT: 'This role is not enabled for the pilot.',
        NO_OUTLET_ACCESS: 'This account has no active outlet membership.',
      } as const
      res.status(403).json({
        error: {
          code: resolution.code,
          message: messages[resolution.code],
          request_id: requestId,
        },
      })
      return null
    }

    const { membership } = resolution
    const authorization = authorizeStaffEndpoint(membership.role, req.method, requestPath)
    if (!authorization.allowed) {
      res.status(403).json({
        error: { code: 'FORBIDDEN', message: 'Your role is not allowed to perform this action.', request_id: requestId },
      })
      return null
    }

    return {
      userId: membership.userId,
      membershipId: membership.membershipId,
      uid: membership.uid,
      email: membership.email,
      businessId: membership.businessId,
      outletId: membership.outletId,
      outletName: membership.outletName ?? null,
      role: membership.role,
    }
  } catch {
    res.status(503).json({ error: { code: 'STAFF_ACCESS_UNAVAILABLE', request_id: requestId } })
    return null
  }
}

// Answers the request itself when no database connection is free.
async function connect(res: Response, requestId: string): Promise<PoolClient | null> {
  try {
    return await getDatabasePool().connect()
  } catch {
    res.status(503).json({ error: { code: 'SERVER_UNAVAILABLE', request_id: requestId } })
    return null
  }
}

async function audit(
  context: AccessContext, requestId: string, action: string, entityType: string, entityId: string,
  metadata: object = {}, reason: string | null = null, db: Pool | PoolClient = getDatabasePool(),
) {
  await db.query(
    `INSERT INTO audit_events
       (actor_user_id, business_id, outlet_id, action, entity_type, entity_id, request_id, metadata, reason)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9)`,
    [context.userId, context.businessId, context.outletId, action, entityType, entityId, requestId, JSON.stringify(metadata), reason],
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

  res.status(200).json({
    user: { uid: context.uid, email: context.email },
    memberships: [{
      id: context.membershipId,
      role: context.role,
      ...(context.outletName ? { outletName: context.outletName } : {}),
    }],
    permissions: ROLE_PERMISSIONS[context.role],
  })
}

// The add-ons offered on menu item "i", linked to the item or its category.
const ITEM_ADDONS_SQL = `COALESCE((
  SELECT json_agg(json_build_object('id', m.id, 'name', m.name, 'priceMinor', m.price_minor) ORDER BY m.name)
  FROM menu_modifiers m
  WHERE m.is_active AND m.business_id = i.business_id AND m.outlet_id = i.outlet_id
    AND EXISTS (SELECT 1 FROM menu_modifier_links l
                WHERE l.modifier_id = m.id AND (l.item_id = i.id OR l.category_id = i.category_id))
), '[]'::json) AS addons`

// Hidden items are only for people who can edit the menu, even when their category is hidden too.
async function loadMenu(businessId: string, outletId: string, withHidden: boolean) {
  const result = await getDatabasePool().query(
    `SELECT c.id AS category_id, c.name AS category_name, c.display_order,
            i.id, i.name, i.description, i.status, i.base_price_minor,
            i.currency, i.tax_rate_basis_points, i.is_featured, i.diet, i.version, ${ITEM_ADDONS_SQL}
     FROM menu_categories c
     LEFT JOIN menu_items i ON i.category_id = c.id
     WHERE c.business_id = $1 AND c.outlet_id = $2 
       AND CASE WHEN $3 THEN c.is_active OR i.status = 'PAUSED' ELSE c.is_active AND i.status <> 'PAUSED' END
     ORDER BY c.display_order, c.name, i.name`,
    [businessId, outletId, withHidden],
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
        diet: row.diet,
        version: row.version,
        addons: row.addons,
      })
    }
  }
  return [...categories.values()]
}

async function handleMenu(req: Request, res: Response, requestId: string) {
  const context = await getAccessContext(req, res, requestId)
  if (!context) return
  const categories = await loadMenu(context.businessId, context.outletId, hasAction(context.role, ACTIONS.menuWrite))
  res.status(200).json({ categories, request_id: requestId })
}

async function handlePublicMenu(res: Response, requestId: string) {
  const outlet = await getDatabasePool().query(
    `SELECT b.id AS business_id, o.id AS outlet_id
     FROM outlets o JOIN businesses b ON b.id = o.business_id
     WHERE o.status = 'active'
     ORDER BY o.created_at LIMIT 1`,
  )
  if (outlet.rowCount === 0) {
    res.status(404).json({ error: { code: 'NOT_FOUND', request_id: requestId } })
    return
  }
  const categories = await loadMenu(outlet.rows[0].business_id, outlet.rows[0].outlet_id, false)
  res.status(200).json({ categories, request_id: requestId })
}

async function handlePublicQuote(req: Request, res: Response, requestId: string) {
  const body = req.body as { lines?: Array<{ itemId: string; quantity: number }> }
  if (!Array.isArray(body.lines) || body.lines.length === 0) {
    res.status(400).json({ error: { code: 'VALIDATION_ERROR', request_id: requestId } })
    return
  }
  const outlet = await getDatabasePool().query(
    `SELECT b.id AS business_id, o.id AS outlet_id
     FROM outlets o JOIN businesses b ON b.id = o.business_id
     WHERE o.status = 'active' ORDER BY o.created_at LIMIT 1`,
  )
  if (outlet.rowCount === 0) {
    res.status(404).json({ error: { code: 'NOT_FOUND', request_id: requestId } })
    return
  }
  const itemIds = body.lines.map((line) => line.itemId)
  const items = await getDatabasePool().query(
    `SELECT id, name, base_price_minor
     FROM menu_items
     WHERE business_id = $1 AND outlet_id = $2 AND status = 'AVAILABLE' AND id = ANY($3::uuid[])`,
    [outlet.rows[0].business_id, outlet.rows[0].outlet_id, itemIds],
  )
  const taxSetting = await getDatabasePool().query(
    `SELECT tax_rate_basis_points, is_enabled
     FROM outlet_tax_settings
     WHERE business_id = $1 AND outlet_id = $2`,
    [outlet.rows[0].business_id, outlet.rows[0].outlet_id],
  )
  if (taxSetting.rowCount !== 1) {
    throw new Error('Outlet tax setting is missing.')
  }
  const outletTaxSetting = {
    isEnabled: taxSetting.rows[0].is_enabled,
    taxRateBasisPoints: taxSetting.rows[0].tax_rate_basis_points,
  }
  const byId = new Map(items.rows.map((row) => [row.id, row]))
  let subtotal = 0
  let tax = 0
  const snapshotLines: unknown[] = []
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
    const lineTax = calculateOutletTaxMinor(lineSubtotal, outletTaxSetting)
    if (lineTax === null) {
      throw new Error('Outlet tax calculation exceeded the supported range.')
    }
    subtotal += lineSubtotal
    tax += lineTax
    snapshotLines.push({ itemId: item.id, name: item.name, quantity: line.quantity, unitPriceMinor: item.base_price_minor })
  }
  const quote = await getDatabasePool().query(
    `INSERT INTO price_quotes
       (business_id, outlet_id, expires_at, subtotal_minor, tax_minor, total_minor, snapshot)
     VALUES ($1, $2, now() + interval '5 minutes', $3, $4, $5, $6::jsonb)
     RETURNING id, expires_at`,
    [outlet.rows[0].business_id, outlet.rows[0].outlet_id, subtotal, tax, subtotal + tax, JSON.stringify({ lines: snapshotLines })],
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

// One menu change and its history line are saved together or not at all.
async function withMenuEdit(
  req: Request, res: Response, requestId: string,
  work: (client: PoolClient, context: AccessContext) => Promise<OrderReply>,
) {
  const context = await getAccessContext(req, res, requestId)
  if (!context) return
  await inTransaction(res, requestId, (client) => work(client, context).catch((error: { code?: string }) => {
    if (error.code === '23505') return refuse(409, 'NAME_TAKEN')
    throw error
  }))
}

// A category that was hidden comes back when an item is put in it.
async function chooseCategory(client: PoolClient, context: AccessContext, categoryId: string | null, categoryName: string | null) {
  const chosen = await client.query(
    `UPDATE menu_categories SET is_active = true
     WHERE business_id = $1 AND outlet_id = $2 AND (id = $3 OR lower(name) = lower($4)) RETURNING id, name`,
    [context.businessId, context.outletId, categoryId, categoryName],
  )
  if (chosen.rows[0] || !categoryName) return chosen.rows[0]
  const added = await client.query(
    `INSERT INTO menu_categories (business_id, outlet_id, name, display_order)
     SELECT $1, $2, $3, COALESCE(max(display_order), 0) + 1 FROM menu_categories WHERE business_id = $1 AND outlet_id = $2
     RETURNING id, name`,
    [context.businessId, context.outletId, categoryName],
  )
  return added.rows[0]
}

function handleMenuCreate(req: Request, res: Response, requestId: string) {
  return withMenuEdit(req, res, requestId, async (client, context) => {
    const input = menuItemInput(req.body)
    if (!input?.diet) return refuse(400, 'VALIDATION_ERROR')
    const { categoryId, categoryName, ...fields } = input
    const category = await chooseCategory(client, context, categoryId, categoryName)
    if (!category) return refuse(404, 'NOT_FOUND')
    const item = await client.query(
      `INSERT INTO menu_items (business_id, outlet_id, category_id, name, description, status, base_price_minor, diet)
       VALUES ($1, $2, $3, $4, $5, 'AVAILABLE', $6, $7) RETURNING id`,
      [context.businessId, context.outletId, category.id, fields.name, fields.description, fields.priceMinor, fields.diet],
    )
    await audit(context, requestId, 'menu.item.created', 'menu_item', item.rows[0].id, { ...fields, category: category.name }, null, client)
    return { status: 201, body: { id: item.rows[0].id } }
  })
}

// Either one status switch ({ status, from }) or the whole form with the version it was opened with.
function handleMenuUpdate(req: Request, res: Response, requestId: string, itemId: string | undefined) {
  return withMenuEdit(req, res, requestId, async (client, context) => {
    const body = (req.body ?? {}) as { status?: string; from?: string; version?: number }
    const input = body.status === undefined ? menuItemInput(body) : null
    const statuses: unknown[] = ['AVAILABLE', 'PAUSED', 'SOLD_OUT']
    if (!isUuid(itemId) || !(input ? Number.isInteger(body.version) : statuses.includes(body.status) && statuses.includes(body.from))) {
      return refuse(400, 'VALIDATION_ERROR')
    }
    const found = await client.query(
      `SELECT i.name, i.description, i.base_price_minor AS "priceMinor", i.diet, c.name AS category, i.status, i.version, i.category_id
       FROM menu_items i JOIN menu_categories c ON c.id = i.category_id
       WHERE i.id = $1 AND i.business_id = $2 AND i.outlet_id = $3 FOR UPDATE OF i`,
      [itemId, context.businessId, context.outletId],
    )
    const before = found.rows[0]
    if (!before) return refuse(404, 'NOT_FOUND')
    const done = { status: 200, body: { id: itemId } }

    if (!input) {
      if (before.status === body.status) return done
      // An old screen must not bring back an item that was hidden meanwhile.
      if (before.status !== body.from) return refuse(409, 'CHANGED')
      await client.query('UPDATE menu_items SET status = $2, updated_at = now() WHERE id = $1', [itemId, body.status])
      if (body.from === 'PAUSED') await chooseCategory(client, context, before.category_id, null)
      const hiding = body.from === 'PAUSED' || body.status === 'PAUSED'
      await audit(context, requestId, hiding ? 'menu.item.updated' : 'menu.item.availability', 'menu_item', itemId,
        { name: before.name, changes: { status: { from: before.status, to: body.status } } }, null, client)
      return done
    }

    // A marking can be added or corrected, not taken away.
    if (!input.diet && before.diet) return refuse(400, 'VALIDATION_ERROR')
    const { categoryId, categoryName, ...fields } = input
    const category = await chooseCategory(client, context, categoryId, categoryName)
    if (!category) return refuse(404, 'NOT_FOUND')
    const changes = changedFields(before, { ...fields, category: category.name })
    // Nothing new also covers a second press after the first answer got lost.
    if (Object.keys(changes).length === 0) return done
    if (before.version !== body.version) return refuse(409, 'CHANGED')
    await client.query(
      `UPDATE menu_items SET name = $2, description = $3, base_price_minor = $4, diet = $5, category_id = $6,
         version = version + 1, updated_at = now() WHERE id = $1`,
      [itemId, fields.name, fields.description, fields.priceMinor, fields.diet, category.id],
    )
    await audit(context, requestId, 'menu.item.updated', 'menu_item', itemId, { name: before.name, changes }, null, client)
    return done
  })
}

function handleCategoryUpdate(req: Request, res: Response, requestId: string, categoryId: string | undefined) {
  return withMenuEdit(req, res, requestId, async (client, context) => {
    const name = categoryNameInput(req.body)
    if (!isUuid(categoryId) || !name) return refuse(400, 'VALIDATION_ERROR')
    const before = await client.query(
      'SELECT name FROM menu_categories WHERE id = $1 AND business_id = $2 AND outlet_id = $3 FOR UPDATE',
      [categoryId, context.businessId, context.outletId],
    )
    if (!before.rows[0]) return refuse(404, 'NOT_FOUND')
    const changes = changedFields(before.rows[0], { name })
    if (changes.name) {
      await client.query('UPDATE menu_categories SET name = $2 WHERE id = $1', [categoryId, name])
      await audit(context, requestId, 'menu.category.updated', 'menu_category', categoryId, { name: before.rows[0].name, changes }, null, client)
    }
    return { status: 200, body: { id: categoryId } }
  })
}

async function handleAddons(req: Request, res: Response, requestId: string) {
  const context = await getAccessContext(req, res, requestId)
  if (!context) return
  const result = await getDatabasePool().query(
    `SELECT m.id, m.name, m.price_minor AS "priceMinor", m.is_active AS active, m.version,
            ARRAY(SELECT l.category_id FROM menu_modifier_links l WHERE l.modifier_id = m.id AND l.category_id IS NOT NULL) AS "categoryIds",
            ARRAY(SELECT l.item_id FROM menu_modifier_links l WHERE l.modifier_id = m.id AND l.item_id IS NOT NULL) AS "itemIds"
     FROM menu_modifiers m WHERE m.business_id = $1 AND m.outlet_id = $2 ORDER BY m.name`,
    [context.businessId, context.outletId],
  )
  res.status(200).json({ addons: result.rows, request_id: requestId })
}

// The names an add-on is offered on, for the history. A category and an item can have the same name.
const ADDON_SQL = `SELECT m.name, m.price_minor AS "priceMinor", m.is_active AS active, m.version,
    ARRAY(SELECT COALESCE(c.name || ' (whole category)', i.name) FROM menu_modifier_links l
          LEFT JOIN menu_categories c ON c.id = l.category_id LEFT JOIN menu_items i ON i.id = l.item_id
          WHERE l.modifier_id = m.id ORDER BY 1) AS "offeredOn"
  FROM menu_modifiers m WHERE m.id = $1 AND m.business_id = $2 AND m.outlet_id = $3`

// False when a category or item is not from this outlet.
async function linkAddon(client: PoolClient, context: AccessContext, addonId: string, categoryIds: string[], itemIds: string[]) {
  await client.query('DELETE FROM menu_modifier_links WHERE modifier_id = $1', [addonId])
  const links = await client.query(
    `INSERT INTO menu_modifier_links (business_id, outlet_id, modifier_id, category_id, item_id)
     SELECT business_id, outlet_id, $3::uuid, id, NULL FROM menu_categories WHERE business_id = $1 AND outlet_id = $2 AND id = ANY($4::uuid[])
     UNION ALL
     SELECT business_id, outlet_id, $3::uuid, NULL, id FROM menu_items WHERE business_id = $1 AND outlet_id = $2 AND id = ANY($5::uuid[])`,
    [context.businessId, context.outletId, addonId, categoryIds, itemIds],
  )
  return links.rowCount === categoryIds.length + itemIds.length
}

function handleAddonCreate(req: Request, res: Response, requestId: string) {
  return withMenuEdit(req, res, requestId, async (client, context) => {
    const input = addonInput(req.body)
    if (!input) return refuse(400, 'VALIDATION_ERROR')
    const added = await client.query(
      'INSERT INTO menu_modifiers (business_id, outlet_id, name, price_minor) VALUES ($1, $2, $3, $4) RETURNING id',
      [context.businessId, context.outletId, input.name, input.priceMinor],
    )
    const id = added.rows[0].id
    if (!await linkAddon(client, context, id, input.categoryIds, input.itemIds)) return refuse(404, 'NOT_FOUND')
    const { name, priceMinor, offeredOn } = (await client.query(ADDON_SQL, [id, context.businessId, context.outletId])).rows[0]
    await audit(context, requestId, 'menu.addon.created', 'menu_addon', id, { name, priceMinor, offeredOn }, null, client)
    return { status: 201, body: { id } }
  })
}

// Either hide or show ({ active }) or the whole form with the version it was opened with.
function handleAddonUpdate(req: Request, res: Response, requestId: string, addonId: string | undefined) {
  return withMenuEdit(req, res, requestId, async (client, context) => {
    const body = (req.body ?? {}) as { active?: unknown; version?: number }
    const input = body.active === undefined ? addonInput(body) : null
    if (!isUuid(addonId) || !(input ? Number.isInteger(body.version) : typeof body.active === 'boolean')) return refuse(400, 'VALIDATION_ERROR')
    const scope = [addonId, context.businessId, context.outletId]
    // Locked before reading, so the links that are read belong to the locked version.
    await client.query('SELECT 1 FROM menu_modifiers WHERE id = $1 AND business_id = $2 AND outlet_id = $3 FOR UPDATE', scope)
    const { version, ...before } = (await client.query(ADDON_SQL, scope)).rows[0] ?? {}
    if (!version) return refuse(404, 'NOT_FOUND')

    if (input) {
      await client.query('UPDATE menu_modifiers SET name = $2, price_minor = $3 WHERE id = $1', [addonId, input.name, input.priceMinor])
      if (!await linkAddon(client, context, addonId, input.categoryIds, input.itemIds)) return refuse(404, 'NOT_FOUND')
    } else {
      await client.query('UPDATE menu_modifiers SET is_active = $2 WHERE id = $1', [addonId, body.active])
    }
    const { version: _, ...after } = (await client.query(ADDON_SQL, scope)).rows[0]
    const changes = changedFields(before, after)
    if (Object.keys(changes).length > 0) {
      if (input) {
        if (version !== body.version) return refuse(409, 'CHANGED')
        await client.query('UPDATE menu_modifiers SET version = version + 1 WHERE id = $1', [addonId])
      }
      await audit(context, requestId, 'menu.addon.updated', 'menu_addon', addonId, { name: before.name, changes }, null, client)
    }
    return { status: 200, body: { id: addonId } }
  })
}

async function handleTables(req: Request, res: Response, requestId: string) {
  const context = await getAccessContext(req, res, requestId)
  if (!context) return
  const result = await getDatabasePool().query(
    `SELECT id, label, capacity, status FROM tables
     WHERE outlet_id = $1 AND business_id = $2
     ORDER BY status = 'OUT_OF_SERVICE', label`,
    [context.outletId, context.businessId],
  )
  res.status(200).json({ tables: result.rows, request_id: requestId })
}

async function handleTableUpdate(req: Request, res: Response, requestId: string, tableId: string | undefined) {
  const context = await getAccessContext(req, res, requestId)
  if (!context || !tableId) return
  const body = req.body as { status?: string }
  if (!body.status || !['AVAILABLE', 'OCCUPIED', 'NEEDS_CLEANING', 'OUT_OF_SERVICE'].includes(body.status)) {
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
  const body = req.body as { tableId?: string; lines?: Array<{ itemId: string; quantity: number; addonIds?: unknown }> }
  if (!Array.isArray(body.lines) || body.lines.length === 0) {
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
    `SELECT i.id, i.name, i.base_price_minor, ${ITEM_ADDONS_SQL}
     FROM menu_items i
     WHERE i.business_id = $1 AND i.outlet_id = $2 AND i.status = 'AVAILABLE' AND i.id = ANY($3::uuid[])`,
    [context.businessId, context.outletId, itemIds],
  )
  const taxSetting = await getDatabasePool().query(
    `SELECT tax_rate_basis_points, is_enabled
     FROM outlet_tax_settings
     WHERE business_id = $1 AND outlet_id = $2`,
    [context.businessId, context.outletId],
  )
  if (taxSetting.rowCount !== 1) {
    throw new Error('Outlet tax setting is missing.')
  }
  const outletTaxSetting = {
    isEnabled: taxSetting.rows[0].is_enabled,
    taxRateBasisPoints: taxSetting.rows[0].tax_rate_basis_points,
  }
  const byId = new Map(items.rows.map((row) => [row.id, row]))
  let subtotal = 0
  let tax = 0
  const snapshotLines: unknown[] = []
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
    const addons = chooseAddons(item.addons, line.addonIds)
    if (!addons) {
      res.status(400).json({ error: { code: 'VALIDATION_ERROR', request_id: requestId } })
      return
    }
    const unitPriceMinor = addons.reduce((sum, addon) => sum + addon.priceMinor, item.base_price_minor)
    const lineSubtotal = unitPriceMinor * line.quantity
    if (!Number.isSafeInteger(lineSubtotal) || subtotal + lineSubtotal > 2_147_483_647) {
      res.status(400).json({ error: { code: 'VALIDATION_ERROR', request_id: requestId } })
      return
    }
    const lineTax = calculateOutletTaxMinor(lineSubtotal, outletTaxSetting)
    if (
      lineTax === null
      || tax + lineTax > 2_147_483_647
      || subtotal + lineSubtotal + tax + lineTax > 2_147_483_647
    ) {
      res.status(400).json({ error: { code: 'VALIDATION_ERROR', request_id: requestId } })
      return
    }
    subtotal += lineSubtotal
    tax += lineTax
    snapshotLines.push({ itemId: item.id, name: item.name, quantity: line.quantity, unitPriceMinor, addons })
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
  const result = await getDatabasePool().query(
    `SELECT o.id, o.business_id, o.outlet_id, o.order_number, o.business_day::text, tables.label AS table_label,
            o.order_status, o.payment_status, o.kitchen_status, o.total_minor, o.created_at
     FROM orders o LEFT JOIN tables ON tables.id = o.table_id
     WHERE o.business_id = $1 AND o.outlet_id = $2
     ORDER BY o.created_at DESC LIMIT 100`,
    [context.businessId, context.outletId],
  )
  const orders = result.rows
    .filter((row) => isWithinAccessScope(context, row))
    .map(({ business_id: _businessId, outlet_id: _outletId, ...order }) => order)
  res.status(200).json({ orders, request_id: requestId })
}

async function handleCashCollection(req: Request, res: Response, requestId: string) {
  const context = await getAccessContext(req, res, requestId)
  if (!context) return
  const result = await getDatabasePool().query(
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
    [context.businessId, context.outletId],
  )
  res.status(200).json({ orders: result.rows, request_id: requestId })
}

async function handleOrderCreate(req: Request, res: Response, requestId: string) {
  const context = await getAccessContext(req, res, requestId)
  if (!context) return
  const body = req.body as { quoteId?: string; channel?: string; tableId?: string; note?: string }
  if (!body.quoteId || !isOrderPlace(body.channel, body.tableId)) {
    res.status(400).json({ error: { code: 'VALIDATION_ERROR', request_id: requestId } })
    return
  }

  const client = await connect(res, requestId)
  if (!client) return
  try {
    await client.query('BEGIN')
    // The lock makes a double tap wait here, so one quote can become only one order.
    const quote = await client.query(
      `SELECT id, snapshot, subtotal_minor, tax_minor, total_minor, expires_at, status
       FROM price_quotes WHERE id = $1 AND business_id = $2 AND outlet_id = $3
       FOR UPDATE`,
      [body.quoteId, context.businessId, context.outletId],
    )
    if (quote.rowCount === 0) {
      await client.query('ROLLBACK')
      res.status(404).json({ error: { code: 'QUOTE_EXPIRED', request_id: requestId } })
      return
    }
    const quoteRow = quote.rows[0]
    if (quoteRow.status === 'CONFIRMED') {
      const placed = await client.query(
        `SELECT o.id, o.order_number, tables.label AS table_label
         FROM orders o LEFT JOIN tables ON tables.id = o.table_id
         WHERE o.price_quote_id = $1 AND o.business_id = $2 AND o.outlet_id = $3`,
        [body.quoteId, context.businessId, context.outletId],
      )
      await client.query('ROLLBACK')
      res.status(200).json({ id: placed.rows[0].id, orderNumber: placed.rows[0].order_number, tableLabel: placed.rows[0].table_label, duplicate: true, request_id: requestId })
      return
    }
    if (quoteRow.status !== 'ACTIVE' || new Date(quoteRow.expires_at).getTime() <= Date.now()) {
      await client.query('ROLLBACK')
      res.status(409).json({ error: { code: 'QUOTE_EXPIRED', request_id: requestId } })
      return
    }
    const snapshotLines = quoteRow.snapshot.lines as Array<{ itemId: string; name: string; quantity: number; unitPriceMinor: number; addons: Addon[] }>
    // The price stays locked for five minutes, but an item can be hidden or sold out meanwhile.
    const gone = await client.query(
      `SELECT 1 FROM menu_items WHERE id = ANY($1::uuid[]) AND status <> 'AVAILABLE' LIMIT 1`,
      [snapshotLines.map((line) => line.itemId)],
    )
    if (gone.rowCount) {
      await client.query('ROLLBACK')
      res.status(409).json({ error: { code: 'ITEM_UNAVAILABLE', request_id: requestId } })
      return
    }
    let tableLabel: string | null = null
    if (body.tableId) {
      const table = await client.query(
        `UPDATE tables SET status = 'OCCUPIED'
         WHERE id = $1 AND business_id = $2 AND outlet_id = $3 AND status <> 'OUT_OF_SERVICE'
         RETURNING label`,
        [body.tableId, context.businessId, context.outletId],
      )
      if (table.rowCount === 0) {
        await client.query('ROLLBACK')
        res.status(409).json({ error: { code: 'TABLE_UNAVAILABLE', request_id: requestId } })
        return
      }
      tableLabel = table.rows[0].label
    }
    const order = await client.query(
      `INSERT INTO orders
         (business_id, outlet_id, table_id, created_by_user_id, business_day, order_number, channel,
          order_status, payment_status, kitchen_status, subtotal_minor, tax_minor, total_minor,
          price_quote_id, note)
       SELECT $1, $2, $3, $4, next.business_day, next.order_number, $5, 'PLACED', 'UNPAID', 'NEW',
              $6, $7, $8, $9, $10
       FROM next_order_number($1, $2) AS next
       RETURNING id, order_number`,
      [context.businessId, context.outletId, body.tableId ?? null, context.userId, body.channel,
       quoteRow.subtotal_minor, quoteRow.tax_minor, quoteRow.total_minor, body.quoteId, body.note?.trim() ?? null],
    )
    for (const line of snapshotLines) {
      await client.query(
        `INSERT INTO order_lines
           (order_id, menu_item_id, name_snapshot, quantity, unit_price_minor, tax_minor, line_total_minor,
            modifier_snapshot, business_id, outlet_id)
         VALUES ($1, $2, $3, $4, $5, 0, $6, $7::jsonb, $8, $9)`,
        [order.rows[0].id, line.itemId, line.name, line.quantity, line.unitPriceMinor, line.unitPriceMinor * line.quantity,
         JSON.stringify(line.addons), context.businessId, context.outletId],
      )
    }
    await client.query(
      `INSERT INTO kitchen_tickets (order_id, business_id, outlet_id, status) VALUES ($1, $2, $3, 'NEW')`,
      [order.rows[0].id, context.businessId, context.outletId],
    )
    await client.query(`UPDATE price_quotes SET status = 'CONFIRMED' WHERE id = $1`, [body.quoteId])
    await client.query('COMMIT')
    await audit(context, requestId, 'order.created', 'order', order.rows[0].id)
    res.status(201).json({ id: order.rows[0].id, orderNumber: order.rows[0].order_number, tableLabel, request_id: requestId })
  } catch {
    await client.query('ROLLBACK')
    res.status(503).json({ error: { code: 'SERVER_UNAVAILABLE', request_id: requestId } })
  } finally {
    client.release()
  }
}

interface OrderReply { status: number; body: Record<string, unknown> }

interface LockedOrder { total_minor: number; order_status: string; kitchen_status: string; paid_minor: number }

const refuse = (status: number, code: string): OrderReply => ({ status, body: { error: { code } } })

// Answers with what `work` returns. A refusal undoes everything.
async function inTransaction(res: Response, requestId: string, work: (client: PoolClient) => Promise<OrderReply>) {
  const client = await connect(res, requestId)
  if (!client) return
  try {
    await client.query('BEGIN')
    const reply = await work(client)
    await client.query(reply.status < 400 ? 'COMMIT' : 'ROLLBACK')
    const { error, ...body } = reply.body as { error?: object }
    res.status(reply.status).json(error ? { error: { ...error, request_id: requestId } } : { ...body, request_id: requestId })
  } catch {
    // The connection may be the thing that failed, so undoing can fail too.
    await client.query('ROLLBACK').catch(() => undefined)
    res.status(503).json({ error: { code: 'SERVER_UNAVAILABLE', request_id: requestId } })
  } finally {
    client.release()
  }
}

// Runs `work` while the order is locked, so payments, kitchen steps and cancelling take turns.
async function withLockedOrder(
  res: Response, requestId: string, context: AccessContext, orderId: string,
  work: (client: PoolClient, order: LockedOrder) => Promise<OrderReply>,
) {
  await inTransaction(res, requestId, async (client) => {
    const order = await client.query(
      `SELECT total_minor, order_status, kitchen_status FROM orders
       WHERE id = $1 AND business_id = $2 AND outlet_id = $3 FOR UPDATE`,
      [orderId, context.businessId, context.outletId],
    )
    if (!order.rows[0]) return refuse(404, 'NOT_FOUND')
    // Read after the lock, so a payment that was just saved is counted.
    const paid = await client.query(
      `SELECT COALESCE(SUM(amount_minor), 0)::integer AS paid_minor FROM payment_allocations
       WHERE order_id = $1 AND allocation_state = 'SETTLED'`,
      [orderId],
    )
    return work(client, { ...order.rows[0], ...paid.rows[0] })
  })
}

async function handleTender(req: Request, res: Response, requestId: string, orderId: string | undefined) {
  const context = await getAccessContext(req, res, requestId)
  if (!context) return
  const body = req.body as { tenderType?: string; amountMinor?: number; externalReference?: string; idempotencyKey?: string }
  if (!isUuid(orderId) || !body.tenderType || !['CASH', 'CARD', 'UPI', 'EXTERNAL'].includes(body.tenderType)
      || !Number.isInteger(body.amountMinor) || (body.amountMinor ?? 0) <= 0 || !body.idempotencyKey) {
    res.status(400).json({ error: { code: 'VALIDATION_ERROR', request_id: requestId } })
    return
  }
  await withLockedOrder(res, requestId, context, orderId, async (client, order) => {
    const repeated = await client.query(
      `SELECT tender_type, amount_minor FROM payment_allocations WHERE order_id = $1 AND idempotency_key = $2`,
      [orderId, body.idempotencyKey],
    )
    if (repeated.rows[0]) {
      const { tender_type: tenderType, amount_minor: amountMinor } = repeated.rows[0]
      return { status: 200, body: { orderId, tenderType, amountMinor, settledMinor: order.paid_minor, duplicate: true } }
    }
    if (order.order_status === 'CANCELLED') return refuse(409, 'ORDER_CANCELLED')
    const settledMinor = order.paid_minor + body.amountMinor!
    if (settledMinor > order.total_minor) return refuse(409, 'AMOUNT_TOO_HIGH')

    await client.query(
      `INSERT INTO payment_allocations
         (order_id, tender_type, amount_minor, external_reference, actor_user_id, idempotency_key, business_id, outlet_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [orderId, body.tenderType, body.amountMinor, body.externalReference ?? null, context.userId, body.idempotencyKey,
       context.businessId, context.outletId],
    )
    if (settledMinor === order.total_minor) {
      await client.query(`UPDATE orders SET payment_status = 'SETTLED', updated_at = now() WHERE id = $1`, [orderId])
    }
    await audit(context, requestId, 'payment.tender.recorded', 'order', orderId,
      { tenderType: body.tenderType, amountMinor: body.amountMinor }, null, client)
    return { status: 201, body: { orderId, tenderType: body.tenderType, amountMinor: body.amountMinor, settledMinor } }
  })
}

async function handleTenderUndo(req: Request, res: Response, requestId: string, orderId: string | undefined, paymentId: string | undefined) {
  const context = await getAccessContext(req, res, requestId)
  if (!context) return
  const reason = cleanReason((req.body as { reason?: unknown }).reason)
  if (!isUuid(orderId) || !isUuid(paymentId) || !reason) {
    res.status(400).json({ error: { code: 'VALIDATION_ERROR', request_id: requestId } })
    return
  }
  await withLockedOrder(res, requestId, context, orderId, async (client) => {
    const payment = await client.query(
      `SELECT tender_type, amount_minor, allocation_state FROM payment_allocations WHERE id = $1 AND order_id = $2`,
      [paymentId, orderId],
    )
    if (!payment.rows[0]) return refuse(404, 'NOT_FOUND')
    if (payment.rows[0].allocation_state === 'REFUNDED') return { status: 200, body: { orderId, duplicate: true } }

    await client.query(
      `UPDATE payment_allocations SET allocation_state = 'REFUNDED', undo_reason = $2, undone_at = now() WHERE id = $1`,
      [paymentId, reason],
    )
    await client.query(`UPDATE orders SET payment_status = 'UNPAID', updated_at = now() WHERE id = $1`, [orderId])
    await audit(context, requestId, 'payment.tender.undone', 'order', orderId,
      { paymentId, tenderType: payment.rows[0].tender_type, amountMinor: payment.rows[0].amount_minor }, reason, client)
    return { status: 200, body: { orderId } }
  })
}

async function handleOrderCancel(req: Request, res: Response, requestId: string, orderId: string | undefined) {
  const context = await getAccessContext(req, res, requestId)
  if (!context) return
  const body = req.body as { reason?: unknown; returnedMinor?: unknown }
  const reason = cleanReason(body.reason)
  const returnedMinor = body.returnedMinor ?? 0
  if (!isUuid(orderId) || reason === null || typeof returnedMinor !== 'number') {
    res.status(400).json({ error: { code: 'VALIDATION_ERROR', request_id: requestId } })
    return
  }
  await withLockedOrder(res, requestId, context, orderId, async (client, order) => {
    if (order.order_status === 'CANCELLED') return { status: 200, body: { orderId, duplicate: true } }
    const refusal = cancelRefusal({
      kitchenStatus: order.kitchen_status,
      isManager: hasAction(context.role, ACTIONS.ordersCancelAny),
      paidMinor: order.paid_minor,
      returnedMinor,
      reason,
    })
    if (refusal) return refuse(refusal === 'MANAGER_REQUIRED' ? 403 : 409, refusal)

    await client.query(
      `UPDATE payment_allocations SET allocation_state = 'REFUNDED', undo_reason = $2, undone_at = now()
       WHERE order_id = $1 AND allocation_state = 'SETTLED'`,
      [orderId, reason],
    )
    await client.query(
      `UPDATE orders SET order_status = 'CANCELLED', kitchen_status = 'CANCELLED', cancel_reason = $2,
              payment_status = CASE WHEN $3::integer > 0 THEN 'REFUNDED' ELSE payment_status END, updated_at = now()
       WHERE id = $1`,
      [orderId, reason || null, order.paid_minor],
    )
    await client.query(
      `WITH ticket AS (
         UPDATE kitchen_tickets SET status = 'CANCELLED', updated_at = now() WHERE order_id = $1 RETURNING id
       )
       INSERT INTO kitchen_events (ticket_id, from_status, to_status, actor_user_id, request_id, business_id, outlet_id)
       SELECT id, $2, 'CANCELLED', $3, $4, $5, $6 FROM ticket`,
      [orderId, order.kitchen_status, context.userId, requestId, context.businessId, context.outletId],
    )
    await audit(context, requestId, 'order.cancelled', 'order', orderId,
      { kitchenStatus: order.kitchen_status, returnedMinor: order.paid_minor }, reason || null, client)
    return { status: 200, body: { orderId } }
  })
}

async function handleOrderDetail(req: Request, res: Response, requestId: string, orderId: string | undefined) {
  const context = await getAccessContext(req, res, requestId)
  if (!context) return
  if (!isUuid(orderId)) {
    res.status(400).json({ error: { code: 'VALIDATION_ERROR', request_id: requestId } })
    return
  }
  const result = await getDatabasePool().query(
    `SELECT o.id, o.order_number, o.business_day::text, tables.label AS table_label, o.created_at,
            o.order_status, o.payment_status, o.kitchen_status, o.cancel_reason,
            o.subtotal_minor, o.tax_minor, o.total_minor,
            json_build_object('name', b.name, 'outlet', outlets.name, 'timezone', outlets.timezone,
              'address', outlets.address, 'phone', outlets.phone, 'fssai', outlets.fssai_number) AS cafe,
            (SELECT COALESCE(json_agg(json_build_object(
                'name', l.name_snapshot, 'quantity', l.quantity, 'total_minor', l.line_total_minor,
                'addons', jsonb_path_query_array(l.modifier_snapshot, '$[*].name')
              ) ORDER BY l.id), '[]'::json)
             FROM order_lines l WHERE l.order_id = o.id) AS items,
            (SELECT COALESCE(json_agg(json_build_object(
                'id', p.id, 'tender_type', p.tender_type, 'amount_minor', p.amount_minor,
                'state', p.allocation_state, 'undo_reason', p.undo_reason, 'created_at', p.created_at
              ) ORDER BY p.created_at), '[]'::json)
             FROM payment_allocations p WHERE p.order_id = o.id) AS payments
     FROM orders o
     JOIN businesses b ON b.id = o.business_id
     JOIN outlets ON outlets.id = o.outlet_id
     LEFT JOIN tables ON tables.id = o.table_id
     WHERE o.id = $1 AND o.business_id = $2 AND o.outlet_id = $3`,
    [orderId, context.businessId, context.outletId],
  )
  if (!result.rows[0]) {
    res.status(404).json({ error: { code: 'NOT_FOUND', request_id: requestId } })
    return
  }
  res.status(200).json({ order: result.rows[0], request_id: requestId })
}

async function handleKds(req: Request, res: Response, requestId: string) {
  const context = await getAccessContext(req, res, requestId)
  if (!context) return
  const { rows } = await getDatabasePool().query(kitchenTicketsQuery, [context.outletId, context.businessId])
  res.status(200).json({ tickets: context.role === 'Cashier' ? rows.map(cashierTicket) : rows, request_id: requestId })
}

async function handleKdsTransition(req: Request, res: Response, requestId: string, ticketId: string | undefined) {
  const context = await getAccessContext(req, res, requestId)
  if (!context || !ticketId) return
  const body = req.body as { status?: string }
  if (!body.status || !['ACCEPTED', 'PREPARING', 'READY', 'SERVED'].includes(body.status)) {
    res.status(400).json({ error: { code: 'VALIDATION_ERROR', request_id: requestId } })
    return
  }
  const client = await connect(res, requestId)
  if (!client) return
  try {
    await client.query('BEGIN')
    // The order is locked first, in the same order as when it is paid or cancelled.
    await client.query(
      `SELECT o.id FROM orders o JOIN kitchen_tickets t ON t.order_id = o.id
       WHERE t.id = $1 AND o.business_id = $2 AND o.outlet_id = $3 FOR UPDATE OF o`,
      [ticketId, context.businessId, context.outletId],
    )
    const ticket = await client.query(
      `SELECT t.id, t.status, t.order_id FROM kitchen_tickets t
       JOIN orders o ON o.id = t.order_id
       WHERE t.id = $1 AND t.outlet_id = $2 AND o.business_id = $3 AND o.outlet_id = $2
       FOR UPDATE OF t`,
      [ticketId, context.outletId, context.businessId],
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
      `UPDATE kitchen_tickets SET status = $2, updated_at = now() WHERE id = $1 AND outlet_id = $3`,
      [ticketId, body.status, context.outletId],
    )
    await client.query(
      `INSERT INTO kitchen_events (ticket_id, from_status, to_status, actor_user_id, request_id, business_id, outlet_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [ticketId, ticket.rows[0].status, body.status, context.userId, requestId, context.businessId, context.outletId],
    )
    await client.query(
      `UPDATE orders SET kitchen_status = $2, updated_at = now()
       WHERE id = $1 AND business_id = $3 AND outlet_id = $4`,
      [ticket.rows[0].order_id, body.status, context.businessId, context.outletId],
    )
    await client.query('COMMIT')
    await audit(context, requestId, 'kds.ticket.transitioned', 'kitchen_ticket', ticketId)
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
  const { day } = req.query
  if (day !== undefined && !isDay(day)) {
    res.status(400).json({ error: { code: 'VALIDATION_ERROR', request_id: requestId } })
    return
  }
  const { rows } = await getDatabasePool().query(daySummaryQuery, [context.outletId, context.businessId, day ?? null])
  res.status(200).json({ summary: rows[0], request_id: requestId })
}

async function handleAudit(req: Request, res: Response, requestId: string) {
  const context = await getAccessContext(req, res, requestId)
  if (!context) return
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

  if (await runtimeDatabaseGuard) {
    res.status(503).json({
      error: { code: 'DATABASE_ROLE_REJECTED', request_id: requestId },
    })
    return
  }

  if (requestPath === '/health') {
    res.status(200).json({ status: 'OK', request_id: requestId })
  } else if (
    ((requestPath === '/public/menu' && req.method === 'GET')
      || (requestPath === '/public/quotes' && req.method === 'POST'))
    && !isPublicQrRoutesEnabled(process.env.PUBLIC_QR_ROUTES_ENABLED)
  ) {
    res.status(404).json({ error: { code: 'NOT_FOUND', request_id: requestId } })
  } else if (requestPath === '/public/menu' && req.method === 'GET') {
    await handlePublicMenu(res, requestId)
  } else if (requestPath === '/public/quotes' && req.method === 'POST') {
    await handlePublicQuote(req, res, requestId)
  } else if (requestPath === '/me') {
    await handleMe(req, res, requestId)
  } else if (requestPath === '/menu' && req.method === 'GET') {
    await handleMenu(req, res, requestId)
  } else if (requestPath === '/tables' && req.method === 'GET') {
    await handleTables(req, res, requestId)
  } else if (/^\/tables\/[^/]+$/.test(requestPath) && req.method === 'PATCH') {
    await handleTableUpdate(req, res, requestId, requestPath.split('/').at(-1))
  } else if (requestPath === '/menu/items' && req.method === 'POST') {
    await handleMenuCreate(req, res, requestId)
  } else if (/^\/menu\/items\/[^/]+$/.test(requestPath) && req.method === 'PATCH') {
    await handleMenuUpdate(req, res, requestId, requestPath.split('/').at(-1))
  } else if (/^\/menu\/categories\/[^/]+$/.test(requestPath) && req.method === 'PATCH') {
    await handleCategoryUpdate(req, res, requestId, requestPath.split('/').at(-1))
  } else if (requestPath === '/menu/addons' && req.method === 'GET') {
    await handleAddons(req, res, requestId)
  } else if (requestPath === '/menu/addons' && req.method === 'POST') {
    await handleAddonCreate(req, res, requestId)
  } else if (/^\/menu\/addons\/[^/]+$/.test(requestPath) && req.method === 'PATCH') {
    await handleAddonUpdate(req, res, requestId, requestPath.split('/').at(-1))
  } else if (requestPath === '/quotes' && req.method === 'POST') {
    await handleQuote(req, res, requestId)
  } else if (requestPath === '/cash-collection' && req.method === 'GET') {
    await handleCashCollection(req, res, requestId)
  } else if (requestPath === '/orders' && req.method === 'GET') {
    await handleOrders(req, res, requestId)
  } else if (requestPath === '/orders' && req.method === 'POST') {
    await handleOrderCreate(req, res, requestId)
  } else if (/^\/orders\/[^/]+$/.test(requestPath) && req.method === 'GET') {
    await handleOrderDetail(req, res, requestId, requestPath.split('/').at(-1))
  } else if (/^\/orders\/[^/]+\/cancel$/.test(requestPath) && req.method === 'POST') {
    await handleOrderCancel(req, res, requestId, requestPath.split('/').at(-2))
  } else if (/^\/orders\/[^/]+\/tenders$/.test(requestPath) && req.method === 'POST') {
    await handleTender(req, res, requestId, requestPath.split('/').at(-2))
  } else if (/^\/orders\/[^/]+\/tenders\/[^/]+\/undo$/.test(requestPath) && req.method === 'POST') {
    await handleTenderUndo(req, res, requestId, requestPath.split('/').at(-4), requestPath.split('/').at(-2))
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
