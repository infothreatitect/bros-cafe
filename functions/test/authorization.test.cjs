const assert = require('node:assert/strict')
const test = require('node:test')
const {
  authorizeStaffEndpoint,
  isPublicQrRoutesEnabled,
  isWithinAccessScope,
  PILOT_ROLES,
  resolveActiveMemberships,
  ROLE_PERMISSIONS,
  STAFF_ENDPOINTS,
} = require('../lib/authorization.js')

test('every staff endpoint allows only roles with its mapped permission', () => {
  for (const endpoint of STAFF_ENDPOINTS) {
    for (const role of PILOT_ROLES) {
      const result = authorizeStaffEndpoint(role, endpoint.method, endpoint.examplePath)
      if (ROLE_PERMISSIONS[role].includes(endpoint.action)) {
        assert.deepEqual(result, { allowed: true, action: endpoint.action }, `${role} ${endpoint.method} ${endpoint.examplePath}`)
      } else {
        assert.deepEqual(result, { allowed: false, status: 403, code: 'FORBIDDEN' }, `${role} ${endpoint.method} ${endpoint.examplePath}`)
      }
    }
  }
})

test('unmapped staff endpoints are denied by default', () => {
  for (const role of PILOT_ROLES) {
    assert.deepEqual(authorizeStaffEndpoint(role, 'DELETE', '/orders/order-1'), {
      allowed: false,
      status: 403,
      code: 'FORBIDDEN',
    })
  }
  assert.deepEqual(authorizeStaffEndpoint('Platform operator', 'GET', '/audit'), {
    allowed: false,
    status: 403,
    code: 'FORBIDDEN',
  })
})

test('rejects multiple active memberships instead of choosing one', () => {
  const membership = {
    membershipId: 'membership-1',
    userId: 'user-1',
    uid: 'auth-user-1',
    email: 'staff@example.test',
    role: 'Cashier',
    businessId: 'business-1',
    outletId: 'outlet-1',
  }
  const singleMembership = resolveActiveMemberships([membership])
  assert.equal(singleMembership.ok, true)
  if (singleMembership.ok) assert.equal(singleMembership.membership.membershipId, 'membership-1')

  assert.deepEqual(resolveActiveMemberships([membership, { ...membership, membershipId: 'membership-2' }]), {
    ok: false,
    code: 'MULTIPLE_ACTIVE_MEMBERSHIPS',
  })
})

test('refuses resources outside the membership business and outlet', () => {
  const context = { businessId: 'business-1', outletId: 'outlet-1' }
  assert.equal(isWithinAccessScope(context, { business_id: 'business-1', outlet_id: 'outlet-1' }), true)
  assert.equal(isWithinAccessScope(context, { business_id: 'business-1', outlet_id: 'outlet-2' }), false)
  assert.equal(isWithinAccessScope(context, { business_id: 'business-2', outlet_id: 'outlet-1' }), false)
})

test('public QR routes require explicit opt-in', () => {
  assert.equal(isPublicQrRoutesEnabled(undefined), false)
  assert.equal(isPublicQrRoutesEnabled('false'), false)
  assert.equal(isPublicQrRoutesEnabled('true'), true)
})
