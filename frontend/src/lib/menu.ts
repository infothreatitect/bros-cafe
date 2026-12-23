import { parseRupees } from './money'

type Line = { id: string; name: string; addons: { id: string; name: string }[]; addonIds: string[] }
type OnMenu = { id: string; status: string; addons: { id: string }[] }

// The names in the cart that were hidden or sold out after the POS loaded its menu.
export function missingFromMenu(cart: Line[], items: OnMenu[]) {
  return [...new Set(cart.flatMap((line) => {
    const item = items.find(({ id }) => id === line.id)
    if (item?.status !== 'AVAILABLE') return [line.name]
    return line.addons.filter((addon) => line.addonIds.includes(addon.id) && !item.addons.some(({ id }) => id === addon.id)).map((addon) => addon.name)
  }))]
}

// Unlike an item, an add-on may be free.
export function parseAddonRupees(text: string) {
  return /^0+(\.0{1,2})?$/.test(text.trim()) ? 0 : parseRupees(text)
}
