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
    expect(getStaffNavigation('Cashier').map((item) => item.path)).toContain('/pos')
    expect(getStaffNavigation('Cashier').map((item) => item.path)).toContain('/payments')
    expect(getStaffNavigation('Cashier').map((item) => item.path)).not.toContain('/reports')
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

  it('provides distinct navigation for every documented role', () => {
    for (const role of STAFF_ROLES) {
      const navigation = getStaffNavigation(role)
      expect(navigation.length).toBeGreaterThan(0)
      expect(navigation[0].path).toBe(role === 'Kitchen staff' ? '/kds' : '/')
    }

    expect(getStaffNavigation('Platform operator')[1]).toEqual({
      label: 'Business access',
      path: '/business-access',
    })
    expect(getStaffNavigation('Outlet manager').at(-1)).toEqual({
      label: 'Outlet access',
      path: '/outlet-access',
    })
  })
})
