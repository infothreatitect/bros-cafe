export function isDiet(value: unknown): value is 'VEG' | 'NON_VEG' {
  return value === 'VEG' || value === 'NON_VEG'
}

export interface Addon { id: string; name: string; priceMinor: number }

// Returns null when an add-on is repeated or is not offered on this item.
export function chooseAddons(offered: Addon[], ids: unknown): Addon[] | null {
  if (ids === undefined) return []
  if (!Array.isArray(ids) || new Set(ids).size !== ids.length) return null
  const chosen = offered.filter((addon) => ids.includes(addon.id))
  return chosen.length === ids.length ? chosen : null
}

// Dine-in needs a table, takeaway must not have one.
export function isOrderPlace(channel: unknown, tableId: unknown) {
  return channel === 'DINE_IN' ? typeof tableId === 'string' && tableId !== '' : channel === 'TAKEAWAY' && tableId === undefined
}

const kitchenTransitions: Record<string, readonly string[]> = {
  NEW: ['ACCEPTED', 'CANCELLED'],
  ACCEPTED: ['PREPARING', 'CANCELLED'],
  PREPARING: ['READY', 'CANCELLED'],
  READY: ['SERVED'],
}

export function isAllowedKitchenTransition(from: string, to: string) {
  return kitchenTransitions[from]?.includes(to) ?? false
}

export function calculateTaxMinor(lineSubtotal: number, taxRateBasisPoints: number) {
  const amount = (BigInt(lineSubtotal) * BigInt(taxRateBasisPoints) + 5000n) / 10000n
  if (amount > 2_147_483_647n) return null
  return Number(amount)
}

export function calculateOutletTaxMinor(
  lineSubtotal: number,
  setting: { isEnabled: boolean; taxRateBasisPoints: number },
) {
  return calculateTaxMinor(
    lineSubtotal,
    setting.isEnabled ? setting.taxRateBasisPoints : 0,
  )
}
