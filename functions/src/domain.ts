export function isDiet(value: unknown): value is 'VEG' | 'NON_VEG' {
  return value === 'VEG' || value === 'NON_VEG'
}

export interface Addon { id: string; name: string; priceMinor: number }

// Returns null when an add-on is repeated or is not offered on this item.
export function chooseAddons(offered: Addon[], ids: unknown): Addon[] | null {
  if (ids === undefined) return []
  if (!Array.isArray(ids) || new Set(ids).size !== ids.length) return null
  const chosen = offered.filter((addon) => ids.includes(addon.id))
  return chosen.length === ids.length ? chosen : null
}

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value)
}

const cleanText = (value: unknown, maxLength: number) => {
  const text = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : null
  return text !== null && text.length <= maxLength ? text : null
}
// Up to one lakh rupees, so an extra typed zero or two is noticed.
const isPrice = (value: unknown, minimum: number): value is number =>
  Number.isInteger(value) && Number(value) >= minimum && Number(value) <= 10_000_000
const isIdList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every(isUuid) && new Set(value).size === value.length

// The whole item form, or null when something is missing or wrong. The category is chosen or newly typed, never both.
export function menuItemInput(body: unknown) {
  const { name, description, priceMinor, diet, categoryId, categoryName } = (body ?? {}) as Record<string, unknown>
  const item = { name: cleanText(name, 80), description: cleanText(description, 300) }
  if (!item.name || item.description === null || !isPrice(priceMinor, 1) || (diet !== null && !isDiet(diet))) return null
  const fields = { name: item.name, description: item.description, priceMinor, diet }
  if (categoryName === undefined) return isUuid(categoryId) ? { ...fields, categoryId, categoryName: null } : null
  const typed = cleanText(categoryName, 80)
  return typed && categoryId === undefined ? { ...fields, categoryId: null, categoryName: typed } : null
}

export function addonInput(body: unknown) {
  const { name, priceMinor, categoryIds, itemIds } = (body ?? {}) as Record<string, unknown>
  const cleanName = cleanText(name, 80)
  if (!cleanName || !isPrice(priceMinor, 0) || !isIdList(categoryIds) || !isIdList(itemIds)) return null
  return categoryIds.length + itemIds.length > 0 ? { name: cleanName, priceMinor, categoryIds, itemIds } : null
}

export function categoryNameInput(body: unknown) {
  return cleanText((body as { name?: unknown } | null | undefined)?.name, 80) || null
}

// For the history: only what is different, with the old and the new value.
export function changedFields(before: Record<string, unknown>, after: Record<string, unknown>) {
  return Object.fromEntries(Object.keys(after)
    .filter((key) => JSON.stringify(before[key]) !== JSON.stringify(after[key]))
    .map((key) => [key, { from: before[key], to: after[key] }]))
}

// Dine-in needs a table, takeaway must not have one.
export function isOrderPlace(channel: unknown, tableId: unknown) {
  return channel === 'DINE_IN' ? typeof tableId === 'string' && tableId !== '' : channel === 'TAKEAWAY' && tableId === undefined
}

const kitchenTransitions: Record<string, readonly string[]> = {
  NEW: ['ACCEPTED'],
  ACCEPTED: ['PREPARING'],
  PREPARING: ['READY'],
  READY: ['SERVED'],
}

export function isAllowedKitchenTransition(from: string, to: string) {
  return kitchenTransitions[from]?.includes(to) ?? false
}

// Longest wait first. The database works out the minutes, so a wrong tablet clock does not matter.
export const kitchenTicketsQuery = `
  SELECT t.id, o.order_number, tables.label AS table_label, t.status,
         floor(extract(epoch FROM now() - t.created_at) / 60)::int AS waiting_minutes,
         (t.status = 'SERVED' OR (t.status = 'CANCELLED' AND t.updated_at < now() - interval '10 minutes')) AS done,
         COALESCE(json_agg(json_build_object(
           'name', l.name_snapshot, 'quantity', l.quantity,
           'addons', jsonb_path_query_array(l.modifier_snapshot, '$[*].name')
         ) ORDER BY l.id) FILTER (WHERE l.id IS NOT NULL), '[]'::json) AS items
  FROM kitchen_tickets t
  JOIN orders o ON o.id = t.order_id
  LEFT JOIN tables ON tables.id = o.table_id
    AND tables.business_id = o.business_id AND tables.outlet_id = o.outlet_id
  LEFT JOIN order_lines l ON l.order_id = o.id
  WHERE t.outlet_id = $1 AND o.business_id = $2 AND o.outlet_id = $1
    AND o.business_day = outlet_business_day($1)
  GROUP BY t.id, o.order_number, tables.label
  ORDER BY t.created_at, t.id`

// A cashier only looks, and gets only the approved fields.
export function cashierTicket(ticket: Record<string, unknown>) {
  const { order_number, table_label, status, done, items } = ticket
  return { order_number, table_label, status, done, items }
}

// A real date such as 2026-12-23.
export function isDay(value: unknown): value is string {
  return typeof value === 'string' && /^20\d{2}-\d{2}-\d{2}$/.test(value)
    && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().startsWith(value)
}

// One café day: $1 outlet, $2 business, $3 the day, or null for today.
// Money and the audit lines count when they happened. Order figures follow the day the order was placed.
export const daySummaryQuery = `
  WITH day AS (
    SELECT d.day, o.timezone,
           (d.day + o.day_starts_at) AT TIME ZONE o.timezone AS starts_at,
           (d.day + 1 + o.day_starts_at) AT TIME ZONE o.timezone AS ends_at
    FROM outlets o
    CROSS JOIN LATERAL (SELECT COALESCE($3::date, outlet_business_day(o.id)) AS day) d
    WHERE o.id = $1 AND o.business_id = $2
  ), money AS (
    SELECT p.tender_type,
           COALESCE(SUM(p.amount_minor) FILTER (WHERE p.created_at >= day.starts_at AND p.created_at < day.ends_at), 0) AS taken_minor,
           COALESCE(SUM(p.amount_minor) FILTER (WHERE p.undone_at >= day.starts_at AND p.undone_at < day.ends_at), 0) AS undone_minor
    FROM payment_allocations p CROSS JOIN day
    WHERE p.outlet_id = $1 AND p.business_id = $2 AND p.allocation_state IN ('SETTLED', 'REFUNDED')
      AND ((p.created_at >= day.starts_at AND p.created_at < day.ends_at)
        OR (p.undone_at >= day.starts_at AND p.undone_at < day.ends_at))
    GROUP BY p.tender_type
    ORDER BY p.tender_type
  ), placed AS (
    SELECT o.id, o.order_number, o.business_day, o.total_minor, o.order_status = 'CANCELLED' AS cancelled,
           CASE WHEN o.order_status = 'CANCELLED' THEN 0 ELSE o.total_minor - paid.amount_minor END AS due_minor
    FROM orders o
    JOIN day ON day.day = o.business_day
    CROSS JOIN LATERAL (
      SELECT COALESCE(SUM(p.amount_minor), 0) AS amount_minor FROM payment_allocations p
      WHERE p.order_id = o.id AND p.allocation_state = 'SETTLED'
    ) paid
    WHERE o.outlet_id = $1 AND o.business_id = $2
  ), to_check AS (
    SELECT id AS order_id, order_number, business_day, 'UNPAID' AS kind, due_minor AS amount_minor,
           NULL::text AS tender_type, NULL::int AS returned_minor, NULL::timestamptz AS at, NULL::text AS reason, NULL::text AS done_by
    FROM placed WHERE due_minor > 0
    UNION ALL
    SELECT o.id, o.order_number, o.business_day,
           CASE a.action WHEN 'order.cancelled' THEN 'CANCELLED' ELSE 'UNDONE' END,
           CASE a.action WHEN 'order.cancelled' THEN o.total_minor ELSE (a.metadata->>'amountMinor')::int END,
           a.metadata->>'tenderType', (a.metadata->>'returnedMinor')::int, a.created_at, a.reason, u.email
    FROM audit_events a
    CROSS JOIN day
    JOIN orders o ON o.id = a.entity_id::uuid AND o.outlet_id = $1 AND o.business_id = $2
    LEFT JOIN users u ON u.id = a.actor_user_id
    WHERE a.outlet_id = $1 AND a.business_id = $2 AND a.action IN ('order.cancelled', 'payment.tender.undone')
      AND a.created_at >= day.starts_at AND a.created_at < day.ends_at
  )
  SELECT day.day::text, day.timezone, outlet_business_day($1)::text AS today,
         (SELECT COALESCE(json_agg(money), '[]'::json) FROM money) AS money,
         (SELECT json_build_object(
            'count', COUNT(*) FILTER (WHERE NOT cancelled),
            'value_minor', COALESCE(SUM(total_minor) FILTER (WHERE NOT cancelled), 0),
            'unpaid_minor', COALESCE(SUM(due_minor), 0),
            'cancelled', COUNT(*) FILTER (WHERE cancelled)) FROM placed) AS orders,
         (SELECT COALESCE(json_agg(to_check ORDER BY at NULLS FIRST, order_number), '[]'::json) FROM to_check) AS to_check
  FROM day`

// Returns '' when no reason was given, and null when it is not usable text.
export function cleanReason(value: unknown): string | null {
  if (value === undefined) return ''
  return typeof value === 'string' && value.trim().length <= 200 ? value.trim() : null
}

// Returns why an order cannot be cancelled, or null when it can.
export function cancelRefusal(order: {
  kitchenStatus: string
  isManager: boolean
  paidMinor: number
  returnedMinor: number
  reason: string
}) {
  if (order.kitchenStatus !== 'NEW' || order.paidMinor > 0) {
    if (!order.isManager) return 'MANAGER_REQUIRED'
    if (!order.reason) return 'REASON_REQUIRED'
  }
  return order.returnedMinor === order.paidMinor ? null : 'RETURN_MISMATCH'
}

export function calculateTaxMinor(lineSubtotal: number, taxRateBasisPoints: number) {
  const amount = (BigInt(lineSubtotal) * BigInt(taxRateBasisPoints) + 5000n) / 10000n
  if (amount > 2_147_483_647n) return null
  return Number(amount)
}

export function calculateOutletTaxMinor(
  lineSubtotal: number,
  setting: { isEnabled: boolean; taxRateBasisPoints: number },
) {
  return calculateTaxMinor(
    lineSubtotal,
    setting.isEnabled ? setting.taxRateBasisPoints : 0,
  )
}
