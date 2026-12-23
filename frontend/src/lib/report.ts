export type Money = { tender_type: string; taken_minor: number; undone_minor: number }

// Cash and UPI always show, so an empty row means none was taken. Card and Other show only when used.
export function moneyRows(money: Money[]) {
  const rows = ['CASH', 'UPI', 'CARD', 'EXTERNAL'].flatMap((tender_type) => {
    const found = money.find((row) => row.tender_type === tender_type)
    if (!found && tender_type !== 'CASH' && tender_type !== 'UPI') return []
    const { taken_minor, undone_minor } = found ?? { taken_minor: 0, undone_minor: 0 }
    return [{ tender_type, taken_minor, undone_minor, kept_minor: taken_minor - undone_minor }]
  })
  const sum = (key: 'taken_minor' | 'undone_minor' | 'kept_minor') => rows.reduce((total, row) => total + row[key], 0)
  return { rows, total: { taken_minor: sum('taken_minor'), undone_minor: sum('undone_minor'), kept_minor: sum('kept_minor') } }
}
