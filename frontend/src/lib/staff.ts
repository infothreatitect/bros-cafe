export const STAFF_ROLES = [
  'Business owner',
  'Outlet manager',
  'Cashier',
  'Kitchen staff',
] as const

export type StaffRole = (typeof STAFF_ROLES)[number]

export interface StaffMembership {
  id: string
  role: StaffRole
  outletName?: string
}

export interface StaffProfile {
  user: {
    uid: string
    email: string
  }
  memberships: StaffMembership[]
  permissions: string[]
}

export interface StaffNavigationItem {
  label: string
  path: string
  permission: string
}

const staffNavigation: StaffNavigationItem[] = [
  { label: 'Overview', path: '/', permission: 'profile.read' },
  { label: 'POS', path: '/pos', permission: 'orders.create' },
  { label: 'Orders', path: '/orders', permission: 'orders.read' },
  { label: 'Kitchen display', path: '/kds', permission: 'kds.read' },
  { label: 'Menu', path: '/menu', permission: 'menu.read' },
  { label: 'Pricing', path: '/pricing', permission: 'pricing.read' },
  { label: 'Tables & QR', path: '/tables', permission: 'tables.read' },
  { label: 'Payments', path: '/payments', permission: 'payments.tender.record' },
  { label: 'Reports', path: '/reports', permission: 'reports.financial.read' },
  { label: 'Staff access', path: '/staff-access', permission: 'users.manage' },
  { label: 'Business settings', path: '/business-settings', permission: 'business.settings.read' },
  { label: 'Outlet access', path: '/outlet-access', permission: 'outlet.manage' },
  { label: 'My permissions', path: '/my-permissions', permission: 'profile.read' },
  { label: 'Station access', path: '/station-access', permission: 'station.read' },
  { label: 'Audit log', path: '/audit', permission: 'audit.read' },
]

export function getStaffNavigation(permissions: readonly string[]): StaffNavigationItem[] {
  return staffNavigation.filter((item) => permissions.includes(item.permission))
}

export function hasStaffRoutePermission(path: string, permissions: readonly string[]): boolean {
  const route = staffNavigation.find((item) => item.path === path)
  return route !== undefined && permissions.includes(route.permission)
}

export function isPublicQrRoutesEnabled(value: string | undefined): boolean {
  return value === 'true'
}

export function isStaffProfile(value: unknown): value is StaffProfile {
  if (typeof value !== 'object' || value === null) {
    return false
  }

  const candidate = value as Record<string, unknown>
  if (
    typeof candidate.user !== 'object' ||
    candidate.user === null ||
    !Array.isArray(candidate.memberships) ||
    candidate.memberships.length !== 1 ||
    !Array.isArray(candidate.permissions) ||
    !candidate.permissions.every((permission) => typeof permission === 'string')
  ) {
    return false
  }

  const user = candidate.user as Record<string, unknown>
  return (
    typeof user.uid === 'string' &&
    typeof user.email === 'string' &&
    candidate.memberships.every(isStaffMembership)
  )
}

function isStaffMembership(value: unknown): value is StaffMembership {
  if (typeof value !== 'object' || value === null) {
    return false
  }

  const candidate = value as Record<string, unknown>
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.role === 'string' &&
    STAFF_ROLES.includes(candidate.role as StaffRole) &&
    (candidate.outletName === undefined || typeof candidate.outletName === 'string')
  )
}
