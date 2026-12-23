type Ticket = { order_number: string; status: string; done: boolean }

const lateAfterMinutes = 15
const toCookStatuses = ['NEW', 'ACCEPTED', 'PREPARING']

export function countOrders(tickets: { status: string }[]) {
  return {
    orders: tickets.filter((ticket) => ticket.status !== 'CANCELLED').length,
    toCook: tickets.filter((ticket) => toCookStatuses.includes(ticket.status)).length,
    ready: tickets.filter((ticket) => ticket.status === 'READY').length,
  }
}

export function isLate(ticket: { status: string; waiting_minutes?: number }) {
  return toCookStatuses.includes(ticket.status) && (ticket.waiting_minutes ?? 0) >= lateAfterMinutes
}

// A new order, or one the kitchen had accepted that is now cancelled.
export function needsSound(before: Ticket[], after: Ticket[]) {
  return after.some((ticket) => {
    const old = before.find((other) => other.order_number === ticket.order_number)
    if (ticket.status === 'NEW') return old?.status !== 'NEW'
    return ticket.status === 'CANCELLED' && old !== undefined && ['ACCEPTED', 'PREPARING', 'READY'].includes(old.status)
  })
}

// True when a finger could land on something other than what was there. New orders join at the end, so they do not count.
export function cardsMoved(before: Ticket[], after: Ticket[]) {
  const cards = (tickets: Ticket[]) => tickets.filter((ticket) => !ticket.done).map((ticket) => `${ticket.order_number} ${ticket.status}`)
  const now = cards(after)
  return cards(before).some((card, place) => card !== now[place])
}
