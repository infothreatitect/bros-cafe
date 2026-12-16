export const STAFF_ROLES = [
  'Platform operator',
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
}

export interface StaffNavigationItem {
  label: string
  path: string
}

const staffNavigation: Record<StaffRole, StaffNavigationItem[]> = {
  'Platform operator': [
    { label: 'Platform overview', path: '/' },
    { label: 'Business access', path: '/business-access' },
    { label: 'Audit log', path: '/audit' },
  ],
  'Business owner': [
    { label: 'Overview', path: '/' },
    { label: 'POS', path: '/pos' },
    { label: 'Orders', path: '/orders' },
    { label: 'Kitchen display', path: '/kds' },
    { label: 'Menu', path: '/menu' },
    { label: 'Pricing', path: '/pricing' },
    { label: 'Tables & QR', path: '/tables' },
    { label: 'Payments', path: '/payments' },
    { label: 'Reports', path: '/reports' },
    { label: 'Staff access', path: '/staff-access' },
    { label: 'Business settings', path: '/business-settings' },
    { label: 'Audit log', path: '/audit' },
  ],
  'Outlet manager': [
    { label: 'Outlet overview', path: '/' },
    { label: 'POS', path: '/pos' },
    { label: 'Orders', path: '/orders' },
    { label: 'Kitchen display', path: '/kds' },
    { label: 'Menu', path: '/menu' },
    { label: 'Pricing', path: '/pricing' },
    { label: 'Tables & QR', path: '/tables' },
    { label: 'Payments', path: '/payments' },
    { label: 'Reports', path: '/reports' },
    { label: 'Outlet access', path: '/outlet-access' },
  ],
  Cashier: [
    { label: 'Staff overview', path: '/' },
    { label: 'POS', path: '/pos' },
    { label: 'Orders', path: '/orders' },
    { label: 'Tables', path: '/tables' },
    { label: 'Cash payments', path: '/payments' },
    { label: 'My permissions', path: '/my-permissions' },
  ],
  'Kitchen staff': [
    { label: 'Kitchen display', path: '/kds' },
  ],
}

export function getStaffNavigation(role: StaffRole): StaffNavigationItem[] {
  return staffNavigation[role]
}

export function isStaffProfile(value: unknown): value is StaffProfile {
  if (typeof value !== 'object' || value === null) {
    return false
  }

  const candidate = value as Record<string, unknown>
  if (typeof candidate.user !== 'object' || candidate.user === null || !Array.isArray(candidate.memberships)) {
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
