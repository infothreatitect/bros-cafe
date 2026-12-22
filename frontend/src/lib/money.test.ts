import { describe, expect, it } from 'vitest'
import { parseRupees } from './money'

describe('parseRupees', () => {
  it('turns typed rupees into whole paise', () => {
    expect(parseRupees('520')).toBe(52000)
    expect(parseRupees(' 520.5 ')).toBe(52050)
    expect(parseRupees('1,250.05')).toBe(125005)
    expect(parseRupees('19.99')).toBe(1999)
    expect(parseRupees('1,25,000')).toBe(12500000)
  })

  it('refuses anything that is not a clear amount', () => {
    for (const text of ['', '0', '0.00', '-5', '5.123', '5.', '.5', '1e3', '₹520', '5 20', 'abc', '99999999', '12,50', '1,25']) {
      expect(parseRupees(text)).toBeNull()
    }
  })
})
