export const PILOT_ROLES = [
  'Business owner',
  'Outlet manager',
  'Cashier',
  'Kitchen staff',
] as const

export type PilotRole = (typeof PILOT_ROLES)[number]

export const ACTIONS = {
  profileRead: 'profile.read',
  menuRead: 'menu.read',
  menuWrite: 'menu.write',
  tablesRead: 'tables.read',
  tablesUpdate: 'tables.update',
  ordersRead: 'orders.read',
  quotesCreate: 'quotes.create',
  ordersCreate: 'orders.create',
  ordersCancel: 'orders.cancel',
  // Also after the kitchen accepted the order or money was taken.
  ordersCancelAny: 'orders.cancel.any',
  tendersRecord: 'payments.tender.record',
  tendersUndo: 'payments.tender.undo',
  kdsRead: 'kds.read',
  kdsTransition: 'kds.transition',
  reportsRead: 'reports.financial.read',
  auditRead: 'audit.read',
  qrCreate: 'qr.create',
  qrRevoke: 'qr.revoke',
  pricingRead: 'pricing.read',
  usersManage: 'users.manage',
  businessSettingsRead: 'business.settings.read',
  outletManage: 'outlet.manage',
  stationRead: 'station.read',
} as const

export type Action = (typeof ACTIONS)[keyof typeof ACTIONS]

export const ROLE_PERMISSIONS = {
  'Business owner': [
    ACTIONS.profileRead,
    ACTIONS.menuRead,
    ACTIONS.menuWrite,
    ACTIONS.tablesRead,
    ACTIONS.tablesUpdate,
    ACTIONS.ordersRead,
    ACTIONS.quotesCreate,
    ACTIONS.ordersCreate,
    ACTIONS.ordersCancel,
    ACTIONS.ordersCancelAny,
    ACTIONS.tendersRecord,
    ACTIONS.tendersUndo,
    ACTIONS.kdsRead,
    ACTIONS.kdsTransition,
    ACTIONS.reportsRead,
    ACTIONS.auditRead,
    ACTIONS.qrCreate,
    ACTIONS.qrRevoke,
    ACTIONS.pricingRead,
    ACTIONS.usersManage,
    ACTIONS.businessSettingsRead,
    ACTIONS.outletManage,
  ],
  'Outlet manager': [
    ACTIONS.profileRead,
    ACTIONS.menuRead,
    ACTIONS.menuWrite,
    ACTIONS.tablesRead,
    ACTIONS.tablesUpdate,
    ACTIONS.ordersRead,
    ACTIONS.quotesCreate,
    ACTIONS.ordersCreate,
    ACTIONS.ordersCancel,
    ACTIONS.ordersCancelAny,
    ACTIONS.tendersRecord,
    ACTIONS.tendersUndo,
    ACTIONS.kdsRead,
    ACTIONS.kdsTransition,
    ACTIONS.reportsRead,
    ACTIONS.auditRead,
    ACTIONS.qrCreate,
    ACTIONS.qrRevoke,
    ACTIONS.outletManage,
  ],
  Cashier: [
    ACTIONS.profileRead,
    ACTIONS.menuRead,
    ACTIONS.ordersRead,
    ACTIONS.quotesCreate,
    ACTIONS.ordersCreate,
    ACTIONS.ordersCancel,
    ACTIONS.tendersRecord,
    ACTIONS.tablesRead,
    ACTIONS.tablesUpdate,
    ACTIONS.kdsRead,
  ],
  'Kitchen staff': [
    ACTIONS.profileRead,
    ACTIONS.kdsRead,
    ACTIONS.kdsTransition,
    ACTIONS.stationRead,
  ],
} as const satisfies Record<PilotRole, readonly Action[]>

export interface StaffEndpoint {
  method: string
  examplePath: string
  pattern: RegExp
  action: Action
}

export const STAFF_ENDPOINTS: readonly StaffEndpoint[] = [
  { method: 'GET', examplePath: '/me', pattern: /^\/me$/, action: ACTIONS.profileRead },
  { method: 'GET', examplePath: '/menu', pattern: /^\/menu$/, action: ACTIONS.menuRead },
  { method: 'GET', examplePath: '/tables', pattern: /^\/tables$/, action: ACTIONS.tablesRead },
  { method: 'POST', examplePath: '/tables/table-1/qr', pattern: /^\/tables\/[^/]+\/qr$/, action: ACTIONS.qrCreate },
  { method: 'POST', examplePath: '/tables/table-1/qr/revoke', pattern: /^\/tables\/[^/]+\/qr\/revoke$/, action: ACTIONS.qrRevoke },
  { method: 'PATCH', examplePath: '/tables/table-1', pattern: /^\/tables\/[^/]+$/, action: ACTIONS.tablesUpdate },
  { method: 'POST', examplePath: '/menu/items', pattern: /^\/menu\/items$/, action: ACTIONS.menuWrite },
  { method: 'PATCH', examplePath: '/menu/items/item-1', pattern: /^\/menu\/items\/[^/]+$/, action: ACTIONS.menuWrite },
  { method: 'PATCH', examplePath: '/menu/categories/category-1', pattern: /^\/menu\/categories\/[^/]+$/, action: ACTIONS.menuWrite },
  { method: 'GET', examplePath: '/menu/addons', pattern: /^\/menu\/addons$/, action: ACTIONS.menuWrite },
  { method: 'POST', examplePath: '/menu/addons', pattern: /^\/menu\/addons$/, action: ACTIONS.menuWrite },
  { method: 'PATCH', examplePath: '/menu/addons/addon-1', pattern: /^\/menu\/addons\/[^/]+$/, action: ACTIONS.menuWrite },
  { method: 'POST', examplePath: '/quotes', pattern: /^\/quotes$/, action: ACTIONS.quotesCreate },
  { method: 'GET', examplePath: '/orders', pattern: /^\/orders$/, action: ACTIONS.ordersRead },
  { method: 'POST', examplePath: '/orders', pattern: /^\/orders$/, action: ACTIONS.ordersCreate },
  { method: 'GET', examplePath: '/orders/order-1', pattern: /^\/orders\/[^/]+$/, action: ACTIONS.ordersRead },
  { method: 'POST', examplePath: '/orders/order-1/cancel', pattern: /^\/orders\/[^/]+\/cancel$/, action: ACTIONS.ordersCancel },
  { method: 'GET', examplePath: '/cash-collection', pattern: /^\/cash-collection$/, action: ACTIONS.tendersRecord },
  { method: 'POST', examplePath: '/orders/order-1/tenders', pattern: /^\/orders\/[^/]+\/tenders$/, action: ACTIONS.tendersRecord },
  { method: 'POST', examplePath: '/orders/order-1/tenders/payment-1/undo', pattern: /^\/orders\/[^/]+\/tenders\/[^/]+\/undo$/, action: ACTIONS.tendersUndo },
  { method: 'GET', examplePath: '/kds/tickets', pattern: /^\/kds\/tickets$/, action: ACTIONS.kdsRead },
  { method: 'POST', examplePath: '/kds/tickets/ticket-1/transitions', pattern: /^\/kds\/tickets\/[^/]+\/transitions$/, action: ACTIONS.kdsTransition },
  { method: 'GET', examplePath: '/reports/summary', pattern: /^\/reports\/summary$/, action: ACTIONS.reportsRead },
  { method: 'GET', examplePath: '/audit', pattern: /^\/audit$/, action: ACTIONS.auditRead },
]

export function isPilotRole(role: string): role is PilotRole {
  return PILOT_ROLES.some((pilotRole) => pilotRole === role)
}

export function getStaffEndpointAction(method: string, path: string): Action | undefined {
  return STAFF_ENDPOINTS.find((endpoint) => endpoint.method === method && endpoint.pattern.test(path))?.action
}

export function hasAction(role: string, action: Action): boolean {
  if (!isPilotRole(role)) return false
  const permissions: readonly Action[] = ROLE_PERMISSIONS[role]
  return permissions.includes(action)
}

export function authorizeStaffEndpoint(
  role: string,
  method: string,
  path: string,
): { allowed: true; action: Action } | { allowed: false; status: 403; code: 'FORBIDDEN' } {
  const action = getStaffEndpointAction(method, path)
  if (!action || !hasAction(role, action)) {
    return { allowed: false, status: 403, code: 'FORBIDDEN' }
  }
  return { allowed: true, action }
}

export interface MembershipCandidate {
  membershipId: string
  userId: string
  uid: string
  email: string
  role: string
  businessId: string | null
  outletId: string | null
  outletName?: string | null
}

export type MembershipResolution =
  | { ok: true; membership: MembershipCandidate & { role: PilotRole; businessId: string; outletId: string } }
  | { ok: false; code: 'FORBIDDEN' | 'MULTIPLE_ACTIVE_MEMBERSHIPS' | 'ROLE_NOT_IN_PILOT' | 'NO_OUTLET_ACCESS' }

export function resolveActiveMemberships(rows: readonly MembershipCandidate[]): MembershipResolution {
  if (rows.length === 0) return { ok: false, code: 'FORBIDDEN' }
  if (rows.length > 1) return { ok: false, code: 'MULTIPLE_ACTIVE_MEMBERSHIPS' }

  const membership = rows[0]
  if (!isPilotRole(membership.role)) return { ok: false, code: 'ROLE_NOT_IN_PILOT' }
  if (!membership.businessId || !membership.outletId) return { ok: false, code: 'NO_OUTLET_ACCESS' }

  return {
    ok: true,
    membership: {
      ...membership,
      role: membership.role,
      businessId: membership.businessId,
      outletId: membership.outletId,
    },
  }
}

export function isWithinAccessScope(
  context: { businessId: string; outletId: string },
  resource: { business_id: string; outlet_id: string },
): boolean {
  return context.businessId === resource.business_id && context.outletId === resource.outlet_id
}

export function isPublicQrRoutesEnabled(value: string | undefined): boolean {
  return value === 'true'
}
