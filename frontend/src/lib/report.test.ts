import { describe, expect, it } from 'vitest'
import { moneyRows } from './report'

describe('moneyRows', () => {
  it('always shows cash and UPI, and works out what was kept', () => {
    expect(moneyRows([{ tender_type: 'CASH', taken_minor: 890000, undone_minor: 24000 }])).toEqual({
      rows: [
        { tender_type: 'CASH', taken_minor: 890000, undone_minor: 24000, kept_minor: 866000 },
        { tender_type: 'UPI', taken_minor: 0, undone_minor: 0, kept_minor: 0 },
      ],
      total: { taken_minor: 890000, undone_minor: 24000, kept_minor: 866000 },
    })
  })

  it('adds card and other only when they were used, and counts them in the total', () => {
    const { rows, total } = moneyRows([
      { tender_type: 'EXTERNAL', taken_minor: 100, undone_minor: 0 },
      { tender_type: 'UPI', taken_minor: 0, undone_minor: 700 },
      { tender_type: 'CARD', taken_minor: 50, undone_minor: 0 },
    ])
    expect(rows.map((row) => row.tender_type)).toEqual(['CASH', 'UPI', 'CARD', 'EXTERNAL'])
    expect(total).toEqual({ taken_minor: 150, undone_minor: 700, kept_minor: -550 })
  })
})
