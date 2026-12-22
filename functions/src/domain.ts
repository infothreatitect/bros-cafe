export function isDiet(value: unknown): value is 'VEG' | 'NON_VEG' {
  return value === 'VEG' || value === 'NON_VEG'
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
