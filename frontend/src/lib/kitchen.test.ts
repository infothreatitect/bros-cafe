import { describe, expect, it } from 'vitest'
import { cardsMoved, countOrders, isLate, needsSound } from './kitchen'

const ticket = (order_number: string, status: string, more = {}) => ({ order_number, status, done: false, ...more })

describe('needsSound', () => {
  it('rings for a new order', () => {
    expect(needsSound([], [ticket('#001', 'NEW')])).toBe(true)
    expect(needsSound([ticket('#001', 'NEW')], [ticket('#001', 'NEW'), ticket('#002', 'NEW')])).toBe(true)
  })

  it('rings when an order the kitchen accepted is cancelled', () => {
    for (const status of ['ACCEPTED', 'PREPARING', 'READY']) {
      expect(needsSound([ticket('#001', status)], [ticket('#001', 'CANCELLED')])).toBe(true)
    }
  })

  it('stays quiet for everything else', () => {
    expect(needsSound([ticket('#001', 'NEW')], [ticket('#001', 'NEW')])).toBe(false)
    expect(needsSound([ticket('#001', 'NEW')], [ticket('#001', 'ACCEPTED')])).toBe(false)
    expect(needsSound([ticket('#001', 'NEW')], [ticket('#001', 'CANCELLED')])).toBe(false)
    expect(needsSound([ticket('#001', 'CANCELLED')], [ticket('#001', 'CANCELLED', { done: true })])).toBe(false)
    expect(needsSound([], [ticket('#001', 'SERVED', { done: true })])).toBe(false)
  })

  it('rings for #001 again on the next café day', () => {
    expect(needsSound([ticket('#001', 'SERVED', { done: true })], [ticket('#001', 'NEW')])).toBe(true)
  })
})

describe('cardsMoved', () => {
  it('is true when a card changes step or leaves', () => {
    expect(cardsMoved([ticket('#001', 'NEW')], [ticket('#001', 'ACCEPTED')])).toBe(true)
    expect(cardsMoved([ticket('#001', 'READY')], [ticket('#001', 'SERVED', { done: true })])).toBe(true)
    expect(cardsMoved([ticket('#001', 'NEW')], [])).toBe(true)
  })

  it('is true when a card comes in ahead of the others', () => {
    const cooking = ticket('#002', 'PREPARING')
    expect(cardsMoved([ticket('#001', 'SERVED', { done: true }), cooking], [ticket('#001', 'CANCELLED'), cooking])).toBe(true)
    expect(cardsMoved([cooking], [ticket('#001', 'NEW'), cooking])).toBe(true)
  })

  it('is false when nothing changed, an order joined, or a finished one went away', () => {
    expect(cardsMoved([ticket('#001', 'NEW')], [ticket('#001', 'NEW'), ticket('#002', 'NEW')])).toBe(false)
    expect(cardsMoved([ticket('#001', 'SERVED', { done: true })], [])).toBe(false)
  })
})

describe('isLate', () => {
  it('starts at 15 minutes and stops once the food is ready', () => {
    expect(isLate({ status: 'NEW', waiting_minutes: 14 })).toBe(false)
    for (const status of ['NEW', 'ACCEPTED', 'PREPARING']) expect(isLate({ status, waiting_minutes: 15 })).toBe(true)
    for (const status of ['READY', 'SERVED', 'CANCELLED']) expect(isLate({ status, waiting_minutes: 60 })).toBe(false)
  })

  it('is never true without a waiting time, as on the cashier page', () => {
    expect(isLate({ status: 'NEW' })).toBe(false)
  })
})

describe('countOrders', () => {
  it('counts what to cook and what is ready, and leaves cancelled orders out of the total', () => {
    const tickets = ['NEW', 'ACCEPTED', 'PREPARING', 'READY', 'SERVED', 'CANCELLED'].map((status) => ({ status }))
    expect(countOrders(tickets)).toEqual({ orders: 5, toCook: 3, ready: 1 })
  })
})
