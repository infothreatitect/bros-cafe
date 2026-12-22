// Typed rupees such as "520", "520.5" or "1,250.05" as whole paise, or null when unclear.
export function parseRupees(text: string): number | null {
  if (!/^(\d{1,7}|\d{1,3}(,\d{2,3})*,\d{3})(\.\d{1,2})?$/.test(text.trim())) return null
  const [rupees, paise = ''] = text.trim().replaceAll(',', '').split('.')
  return Number(rupees) * 100 + Number(paise.padEnd(2, '0')) || null
}
