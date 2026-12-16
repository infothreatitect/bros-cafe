import { describe, expect, it } from 'vitest'
import {
  getStaffNavigation,
  hasStaffRoutePermission,
  isPublicQrRoutesEnabled,
  isStaffProfile,
} from './staff'

describe('staff route access', () => {
  it('shows and guards routes using the server-provided permissions', () => {
    const cashierPermissions = [
      'profile.read',
      'menu.read',
      'orders.read',
      'orders.create',
      'payments.tender.record',
      'tables.read',
      'tables.update',
      'kds.read',
    ]
    const kitchenPermissions = ['profile.read', 'kds.read', 'kds.transition', 'station.read']

    expect(getStaffNavigation(cashierPermissions).map((item) => item.path)).toEqual([
      '/',
      '/pos',
      '/orders',
      '/kds',
      '/menu',
      '/tables',
      '/payments',
      '/my-permissions',
    ])
    expect(hasStaffRoutePermission('/menu', cashierPermissions)).toBe(true)
    expect(hasStaffRoutePermission('/tables', cashierPermissions)).toBe(true)
    expect(hasStaffRoutePermission('/kds', cashierPermissions)).toBe(true)
    expect(hasStaffRoutePermission('/payments', cashierPermissions)).toBe(true)
    expect(hasStaffRoutePermission('/payments', ['reports.financial.read'])).toBe(false)
    expect(hasStaffRoutePermission('/kds', ['profile.read'])).toBe(false)
    expect(hasStaffRoutePermission('/kds', kitchenPermissions)).toBe(true)
    expect(hasStaffRoutePermission('/business-access', ['*'])).toBe(false)
  })

  it('requires exactly one valid pilot membership and a permissions list', () => {
    const profile = {
      user: { uid: 'user-1', email: 'staff@example.test' },
      memberships: [{ id: 'membership-1', role: 'Cashier' }],
      permissions: ['profile.read'],
    }

    expect(isStaffProfile(profile)).toBe(true)
    expect(isStaffProfile({ ...profile, memberships: [...profile.memberships, profile.memberships[0]] })).toBe(false)
    expect(isStaffProfile({ ...profile, permissions: undefined })).toBe(false)
    expect(isStaffProfile({ ...profile, memberships: [{ id: 'membership-1', role: 'Platform operator' }] })).toBe(false)
  })

  it('keeps public QR routes disabled unless explicitly enabled', () => {
    expect(isPublicQrRoutesEnabled(undefined)).toBe(false)
    expect(isPublicQrRoutesEnabled('false')).toBe(false)
    expect(isPublicQrRoutesEnabled('true')).toBe(true)
  })
})
