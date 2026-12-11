import { describe, expect, it } from 'vitest'
import { getStaffNavigation, isStaffProfile, STAFF_ROLES } from './staff'

describe('staff access data', () => {
  it('uses the documented staff roles and role-specific navigation', () => {
    expect(STAFF_ROLES).toEqual([
      'Platform operator',
      'Business owner',
      'Outlet manager',
      'Cashier',
      'Kitchen staff',
    ])
    expect(getStaffNavigation('Cashier')).toEqual([
      { label: 'Staff overview', path: '/' },
      { label: 'My permissions', path: '/my-permissions' },
    ])
    expect(getStaffNavigation('Kitchen staff')).not.toEqual(getStaffNavigation('Cashier'))
    expect(getStaffNavigation('Business owner')).toContainEqual({
      label: 'Staff access',
      path: '/staff-access',
    })
  })

  it('rejects unknown roles in a server profile', () => {
    expect(
      isStaffProfile({
        user: { uid: 'user-1', email: 'staff@example.test' },
        memberships: [{ id: 'membership-1', role: 'Guest/customer' }],
      }),
    ).toBe(false)
  })
})
