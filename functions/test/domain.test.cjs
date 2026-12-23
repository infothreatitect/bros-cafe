const { describe, it } = require('node:test')
const assert = require('node:assert/strict')
const {
  addonInput,
  calculateOutletTaxMinor,
  calculateTaxMinor,
  cancelRefusal,
  cashierTicket,
  changedFields,
  cleanReason,
  chooseAddons,
  isAllowedKitchenTransition,
  isDay,
  isDiet,
  isOrderPlace,
  menuItemInput,
} = require('../lib/domain.js')

describe('kitchen ticket transitions', () => {
  it('allows only the next step, because cancelling has its own rules', () => {
    assert.equal(isAllowedKitchenTransition('NEW', 'ACCEPTED'), true)
    assert.equal(isAllowedKitchenTransition('NEW', 'CANCELLED'), false)
    assert.equal(isAllowedKitchenTransition('PREPARING', 'CANCELLED'), false)
    assert.equal(isAllowedKitchenTransition('READY', 'SERVED'), true)
  })

  it('rejects skipped, reversed, and terminal-state changes', () => {
    assert.equal(isAllowedKitchenTransition('NEW', 'READY'), false)
    assert.equal(isAllowedKitchenTransition('ACCEPTED', 'NEW'), false)
    assert.equal(isAllowedKitchenTransition('SERVED', 'CANCELLED'), false)
    assert.equal(isAllowedKitchenTransition('CANCELLED', 'ACCEPTED'), false)
  })
})

describe('kitchen list for a cashier', () => {
  it('keeps only the approved fields', () => {
    const items = [{ name: 'Cold Coffee', quantity: 1, addons: [] }]
    assert.deepEqual(
      cashierTicket({ id: 'ticket-1', order_number: '#001', table_label: null, status: 'NEW', waiting_minutes: 3, done: false, items, note: 'x' }),
      { order_number: '#001', table_label: null, status: 'NEW', done: false, items },
    )
  })
})

describe('choosing a day for the summary', () => {
  it('accepts only real dates', () => {
    for (const day of ['2026-12-23', '2028-02-29']) assert.equal(isDay(day), true, day)
    for (const day of ['2026-02-29', '2026-13-01', '0002-12-23', '23-12-2026', '2026-12-23T00:00', '', null, undefined, ['2026-12-23']]) {
      assert.equal(isDay(day), false, String(day))
    }
  })
})

describe('menu forms', () => {
  const id = '11111111-1111-4111-8111-111111111111'
  const item = { name: ' Paneer  Burger ', description: '', priceMinor: 14900, diet: 'VEG', categoryId: id }

  it('cleans a good item, with a chosen or a new category', () => {
    assert.deepEqual(menuItemInput(item), { name: 'Paneer Burger', description: '', priceMinor: 14900, diet: 'VEG', categoryId: id, categoryName: null })
    const { categoryId: _, ...rest } = item
    assert.equal(menuItemInput({ ...rest, categoryName: ' Momos ' }).categoryName, 'Momos')
    assert.equal(menuItemInput({ ...item, diet: null }).diet, null)
  })

  it('refuses wrong prices, names, markings and categories', () => {
    for (const wrong of [
      { priceMinor: 0 }, { priceMinor: -1 }, { priceMinor: 1.5 }, { priceMinor: '14900' }, { priceMinor: 10_000_001 }, { priceMinor: undefined },
      { name: '' }, { name: '   ' }, { name: 7 }, { name: 'x'.repeat(81) },
      { description: 'x'.repeat(301) }, { description: 5 }, { diet: 'MAYBE' }, { diet: undefined },
      { categoryId: 'x' }, { categoryId: undefined }, { categoryName: 'Momos' }, { categoryId: undefined, categoryName: ' ' },
    ]) assert.equal(menuItemInput({ ...item, ...wrong }), null, JSON.stringify(wrong))
    for (const wrong of [null, undefined, 'x', []]) assert.equal(menuItemInput(wrong), null)
  })

  it('needs a place to offer an add-on, and allows a free one', () => {
    const addon = { name: 'Extra dip', priceMinor: 0, categoryIds: [id], itemIds: [] }
    assert.deepEqual(addonInput(addon), addon)
    for (const wrong of [
      { categoryIds: [] }, { categoryIds: ['x'] }, { categoryIds: [id, id] }, { itemIds: undefined }, { itemIds: id },
      { priceMinor: -1 }, { priceMinor: null }, { name: '' },
    ]) assert.equal(addonInput({ ...addon, ...wrong }), null, JSON.stringify(wrong))
  })

  it('lists only what changed, with the old and the new value', () => {
    assert.deepEqual(
      changedFields({ name: 'A', priceMinor: 100, offeredOn: ['x'] }, { name: 'A', priceMinor: 200, offeredOn: ['x'] }),
      { priceMinor: { from: 100, to: 200 } },
    )
    assert.deepEqual(changedFields({ offeredOn: ['x'] }, { offeredOn: ['x'] }), {})
  })
})

describe('paise tax arithmetic', () => {
  it('uses integer half-up rounding without exceeding PostgreSQL integer range', () => {
    assert.equal(calculateTaxMinor(1, 4999), 0)
    assert.equal(calculateTaxMinor(1, 5000), 1)
    assert.equal(calculateTaxMinor(2_147_483_647, 10_001), null)
  })

  it('uses the outlet tax rate only when the outlet setting is enabled', () => {
    assert.equal(
      calculateOutletTaxMinor(1000, {
        isEnabled: true,
        taxRateBasisPoints: 500,
      }),
      50,
    )
    assert.equal(
      calculateOutletTaxMinor(1000, {
        isEnabled: false,
        taxRateBasisPoints: 500,
      }),
      0,
    )
  })
})

describe('where an order is for', () => {
  it('needs a table for dine-in and none for takeaway', () => {
    assert.equal(isOrderPlace('DINE_IN', 'table-1'), true)
    assert.equal(isOrderPlace('TAKEAWAY', undefined), true)
    assert.equal(isOrderPlace('DINE_IN', undefined), false)
    assert.equal(isOrderPlace('DINE_IN', ''), false)
    assert.equal(isOrderPlace('DINE_IN', ['table-1']), false)
    assert.equal(isOrderPlace('TAKEAWAY', 'table-1'), false)
    assert.equal(isOrderPlace('COUNTER', undefined), false)
    assert.equal(isOrderPlace(undefined, 'table-1'), false)
  })
})

describe('cancelling an order', () => {
  const fresh = { kitchenStatus: 'NEW', isManager: false, paidMinor: 0, returnedMinor: 0, reason: '' }

  it('lets any counter staff cancel an unpaid order the kitchen has not accepted', () => {
    assert.equal(cancelRefusal(fresh), null)
  })

  it('needs a manager and a reason once the kitchen accepted it', () => {
    for (const kitchenStatus of ['ACCEPTED', 'PREPARING', 'READY', 'SERVED']) {
      assert.equal(cancelRefusal({ ...fresh, kitchenStatus, reason: 'Guest left' }), 'MANAGER_REQUIRED')
      assert.equal(cancelRefusal({ ...fresh, kitchenStatus, isManager: true }), 'REASON_REQUIRED')
      assert.equal(cancelRefusal({ ...fresh, kitchenStatus, isManager: true, reason: 'Guest left' }), null)
    }
  })

  it('needs a manager, a reason and the exact money back once it was paid', () => {
    const paid = { ...fresh, paidMinor: 52000, returnedMinor: 52000, reason: 'Guest left' }
    assert.equal(cancelRefusal(paid), 'MANAGER_REQUIRED')
    assert.equal(cancelRefusal({ ...paid, isManager: true, reason: '' }), 'REASON_REQUIRED')
    assert.equal(cancelRefusal({ ...paid, isManager: true, returnedMinor: 20000 }), 'RETURN_MISMATCH')
    assert.equal(cancelRefusal({ ...paid, isManager: true, returnedMinor: 0 }), 'RETURN_MISMATCH')
    assert.equal(cancelRefusal({ ...paid, isManager: true }), null)
  })

  it('does not claim money was returned when none was taken', () => {
    assert.equal(cancelRefusal({ ...fresh, returnedMinor: 52000 }), 'RETURN_MISMATCH')
  })
})

describe('reasons', () => {
  it('trims them, allows leaving one out, and refuses anything else', () => {
    assert.equal(cleanReason('  Wrong button '), 'Wrong button')
    assert.equal(cleanReason(undefined), '')
    assert.equal(cleanReason('   '), '')
    assert.equal(cleanReason('x'.repeat(200)).length, 200)
    assert.equal(cleanReason('x'.repeat(201)), null)
    assert.equal(cleanReason(null), null)
    assert.equal(cleanReason(['Wrong button']), null)
  })
})

describe('choosing add-ons', () => {
  const cheese = { id: 'cheese', name: 'Extra cheese', priceMinor: 2000 }
  const dip = { id: 'dip', name: 'Extra dip', priceMinor: 1500 }

  it('returns the offered add-ons that were picked', () => {
    assert.deepEqual(chooseAddons([cheese, dip], undefined), [])
    assert.deepEqual(chooseAddons([cheese, dip], ['dip']), [dip])
  })

  it('rejects add-ons that are not offered, repeated or not a list', () => {
    for (const ids of [['other'], ['cheese', 'other'], ['cheese', 'cheese'], 'cheese', null, [null]]) {
      assert.equal(chooseAddons([cheese], ids), null)
    }
  })
})

describe('veg and non-veg marking', () => {
  it('accepts only the two known markings', () => {
    assert.equal(isDiet('VEG'), true)
    assert.equal(isDiet('NON_VEG'), true)
    for (const value of ['veg', '', null, undefined, 1]) assert.equal(isDiet(value), false)
  })
})
