const { describe, it } = require('node:test')
const assert = require('node:assert/strict')
const {
  calculateOutletTaxMinor,
  calculateTaxMinor,
  isAllowedKitchenTransition,
  isDiet,
} = require('../lib/domain.js')

describe('kitchen ticket transitions', () => {
  it('allows the next step and cancellation from active states', () => {
    assert.equal(isAllowedKitchenTransition('NEW', 'ACCEPTED'), true)
    assert.equal(isAllowedKitchenTransition('PREPARING', 'CANCELLED'), true)
    assert.equal(isAllowedKitchenTransition('READY', 'SERVED'), true)
  })

  it('rejects skipped, reversed, and terminal-state changes', () => {
    assert.equal(isAllowedKitchenTransition('NEW', 'READY'), false)
    assert.equal(isAllowedKitchenTransition('ACCEPTED', 'NEW'), false)
    assert.equal(isAllowedKitchenTransition('SERVED', 'CANCELLED'), false)
    assert.equal(isAllowedKitchenTransition('CANCELLED', 'ACCEPTED'), false)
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

describe('veg and non-veg marking', () => {
  it('accepts only the two known markings', () => {
    assert.equal(isDiet('VEG'), true)
    assert.equal(isDiet('NON_VEG'), true)
    for (const value of ['veg', '', null, undefined, 1]) assert.equal(isDiet(value), false)
  })
})
