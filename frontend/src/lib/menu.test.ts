import { expect, it } from 'vitest'
import { missingFromMenu, parseAddonRupees } from './menu'

const cheese = { id: 'cheese', name: 'Extra cheese' }
const dip = { id: 'dip', name: 'Extra dip' }
const line = { id: 'burger', name: 'Burger', addons: [cheese, dip], addonIds: ['cheese'] }

it('names what can no longer be ordered', () => {
  const menu = (status: string, addons: { id: string }[]) => [{ id: 'burger', status, addons }]
  expect(missingFromMenu([line], menu('AVAILABLE', [cheese]))).toEqual([])
  expect(missingFromMenu([line], menu('AVAILABLE', [dip]))).toEqual(['Extra cheese'])
  expect(missingFromMenu([line, line], menu('SOLD_OUT', [cheese]))).toEqual(['Burger'])
  expect(missingFromMenu([line], [])).toEqual(['Burger'])
})

it('allows a free add-on but not an empty or unclear price', () => {
  expect(['0', '0.00', '20', '12.5'].map(parseAddonRupees)).toEqual([0, 0, 2000, 1250])
  expect(['', 'free', '-1', '1.234'].map(parseAddonRupees)).toEqual([null, null, null, null])
})
