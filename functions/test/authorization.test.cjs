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

test('staff endpoint role matrix', async (t) => {
  for (const endpoint of STAFF_ENDPOINTS) {
    await t.test(`${endpoint.method} ${endpoint.examplePath}`, async (endpointTest) => {
      for (const role of PILOT_ROLES) {
        const allowed = ROLE_PERMISSIONS[role].includes(endpoint.action)
        const result = authorizeStaffEndpoint(role, endpoint.method, endpoint.examplePath)
        await endpointTest.test(`${role}: ${allowed ? 'allowed' : '403'}`, () => {
          if (allowed) {
            assert.deepEqual(result, { allowed: true, action: endpoint.action })
          } else {
            assert.deepEqual(result, { allowed: false, status: 403, code: 'FORBIDDEN' })
          }
        })
      }
    })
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

test('cashiers can manage table status and read kitchen tickets without transitions or audit access', () => {
  for (const [method, path] of [
    ['GET', '/tables'],
    ['PATCH', '/tables/table-1'],
    ['GET', '/kds/tickets'],
  ]) {
    assert.equal(authorizeStaffEndpoint('Cashier', method, path).allowed, true)
  }
  for (const [method, path] of [
    ['POST', '/kds/tickets/ticket-1/transitions'],
    ['GET', '/reports/summary'],
    ['GET', '/audit'],
    ['POST', '/tables/table-1/qr'],
    ['POST', '/tables/table-1/qr/revoke'],
  ]) {
    assert.deepEqual(authorizeStaffEndpoint('Cashier', method, path), {
      allowed: false,
      status: 403,
      code: 'FORBIDDEN',
    })
  }
})

test('counter staff can take payments and cancel, but only managers and owners can undo a payment', () => {
  const undo = '/orders/order-1/tenders/payment-1/undo'
  for (const role of ['Business owner', 'Outlet manager', 'Cashier']) {
    assert.equal(authorizeStaffEndpoint(role, 'GET', '/orders/order-1').allowed, true)
    assert.equal(authorizeStaffEndpoint(role, 'POST', '/orders/order-1/tenders').allowed, true)
    assert.equal(authorizeStaffEndpoint(role, 'POST', '/orders/order-1/cancel').allowed, true)
    assert.equal(authorizeStaffEndpoint(role, 'POST', undo).allowed, role !== 'Cashier')
    assert.equal(ROLE_PERMISSIONS[role].includes('orders.cancel.any'), role !== 'Cashier')
  }
  for (const [method, path] of [['GET', '/orders/order-1'], ['POST', '/orders/order-1/cancel'], ['POST', undo]]) {
    assert.equal(authorizeStaffEndpoint('Kitchen staff', method, path).allowed, false)
  }
})

test('only managers and owners can change the menu', () => {
  for (const [method, path] of [
    ['POST', '/menu/items'], ['PATCH', '/menu/items/item-1'], ['PATCH', '/menu/categories/category-1'],
    ['GET', '/menu/addons'], ['POST', '/menu/addons'], ['PATCH', '/menu/addons/addon-1'],
  ]) {
    for (const role of PILOT_ROLES) {
      assert.equal(authorizeStaffEndpoint(role, method, path).allowed, ['Business owner', 'Outlet manager'].includes(role), `${role} ${method} ${path}`)
    }
  }
})

test('QR issue and revoke permissions are restricted to owners and outlet managers', () => {
  for (const role of ['Business owner', 'Outlet manager']) {
    assert.equal(authorizeStaffEndpoint(role, 'POST', '/tables/table-1/qr').allowed, true)
    assert.equal(authorizeStaffEndpoint(role, 'POST', '/tables/table-1/qr/revoke').allowed, true)
  }
  for (const role of ['Cashier', 'Kitchen staff']) {
    assert.equal(authorizeStaffEndpoint(role, 'POST', '/tables/table-1/qr').allowed, false)
    assert.equal(authorizeStaffEndpoint(role, 'POST', '/tables/table-1/qr/revoke').allowed, false)
  }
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

test('fake resource rows expose only the member business and outlet', () => {
  const context = { businessId: 'business-1', outletId: 'outlet-1' }
  const fakeOrders = [
    { order_number: 'OWN-1', business_id: 'business-1', outlet_id: 'outlet-1' },
    { order_number: 'OTHER-OUTLET', business_id: 'business-1', outlet_id: 'outlet-2' },
    { order_number: 'OTHER-BUSINESS', business_id: 'business-2', outlet_id: 'outlet-1' },
  ]
  const visibleOrders = fakeOrders.filter((order) => isWithinAccessScope(context, order))
  assert.deepEqual(visibleOrders.map((order) => order.order_number), ['OWN-1'])
})

test('public QR routes require explicit opt-in', () => {
  assert.equal(isPublicQrRoutesEnabled(undefined), false)
  assert.equal(isPublicQrRoutesEnabled('false'), false)
  assert.equal(isPublicQrRoutesEnabled('true'), true)
})
