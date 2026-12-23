import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from 'firebase/auth'
import { Link, NavLink, Navigate, Route, Routes, useNavigate, useParams } from 'react-router-dom'
import { auth } from './lib/firebase'
import { cardsMoved, countOrders, isLate, needsSound } from './lib/kitchen'
import { missingFromMenu, parseAddonRupees } from './lib/menu'
import { parseRupees } from './lib/money'
import { moneyRows, type Money } from './lib/report'
import {
  getStaffNavigation,
  hasStaffRoutePermission,
  isPublicQrRoutesEnabled,
  isStaffProfile,
  type StaffProfile,
} from './lib/staff'

const publicQrRoutesEnabled = isPublicQrRoutesEnabled(import.meta.env.VITE_PUBLIC_QR_ROUTES_ENABLED)

type Addon = { id: string; name: string; priceMinor: number }
type MenuItem = {
  id: string
  name: string
  description: string
  status: string
  priceMinor: number
  currency: string
  taxRateBasisPoints: number
  featured: boolean
  version: number
  diet: 'VEG' | 'NON_VEG' | null
  addons: Addon[]
}
type MenuCategory = { id: string; name: string; items: MenuItem[] }
type CartLine = MenuItem & { quantity: number }
type POSLine = CartLine & { key: string; addonIds: string[] }
type Quote = { quoteId: string; subtotalMinor: number; taxMinor: number; totalMinor: number }
type TableRow = { id: string; label: string; capacity: number | null; status: string }
type OrderRow = {
  id: string
  order_number: string
  business_day: string
  table_label: string | null
  order_status: string
  payment_status: string
  kitchen_status: string
  total_minor: number
  created_at: string
}
type CashCollectionOrder = {
  id: string
  order_number: string
  business_day: string
  table_label: string | null
  amount_due_minor: number
}
type OrderDetail = OrderRow & {
  cancel_reason: string | null
  subtotal_minor: number
  tax_minor: number
  cafe: { name: string; outlet: string; timezone: string; address: string | null; phone: string | null; fssai: string | null }
  items: (KitchenItem & { total_minor: number })[]
  payments: { id: string; tender_type: string; amount_minor: number; state: string; undo_reason: string | null; created_at: string }[]
}
type KitchenItem = { name: string; quantity: number; addons: string[] }
// A cashier gets no id and no waiting time.
type KitchenTicket = {
  id?: string
  order_number: string
  table_label: string | null
  status: string
  waiting_minutes?: number
  done: boolean
  items: KitchenItem[]
}
type DaySummary = {
  day: string
  today: string
  timezone: string
  money: Money[]
  orders: { count: number; value_minor: number; unpaid_minor: number; cancelled: number }
  to_check: {
    kind: 'UNPAID' | 'UNDONE' | 'CANCELLED'
    order_id: string
    order_number: string
    business_day: string
    amount_minor: number
    tender_type: string | null
    returned_minor: number | null
    at: string | null
    reason: string | null
    done_by: string | null
  }[]
}

class ApiError extends Error {
  status: number
  code: string | undefined
  constructor(status: number, code?: string) {
    super(`Request failed (${status})`)
    this.status = status
    this.code = code
  }
}

async function apiFetch<T>(path: string, user: User, options?: RequestInit): Promise<T> {
  const token = await user.getIdToken()
  const response = await fetch(path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...options?.headers,
    },
  })
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { error?: { code?: string } } | null
    throw new ApiError(response.status, body?.error?.code)
  }
  return await response.json() as T
}

// null while loading. Afterwards data is null when it could not be loaded, so a page never shows 0 instead.
function useApi<T>(path: string | false, user: User) {
  const [answer, setAnswer] = useState<{ key: string; data: T | null; at: number } | null>(null)
  const [asked, setAsked] = useState(0)
  const key = `${asked} ${path}`
  useEffect(() => {
    if (!path) return
    let current = true
    void apiFetch<T>(path, user, { signal: AbortSignal.timeout(10_000) }).catch(() => null).then((data) => {
      if (current) setAnswer({ key, data, at: Date.now() })
    })
    return () => { current = false }
  }, [key, path, user])
  return { answer: answer?.key === key ? answer : null, reload: () => setAsked((count) => count + 1) }
}

const menuStatusLabels: Record<string, string> = { AVAILABLE: 'Available', SOLD_OUT: 'Sold out', PAUSED: 'Hidden' }

const tableStatusLabels: Record<string, string> = { AVAILABLE: 'Free', OCCUPIED: 'Busy', NEEDS_CLEANING: 'Needs cleaning', OUT_OF_SERVICE: 'Out of service' }

const kitchenStatusLabels: Record<string, string> = { NEW: 'New', ACCEPTED: 'Accepted', PREPARING: 'Preparing', READY: 'Ready', SERVED: 'Handed over', CANCELLED: 'Cancelled' }
const paymentStatusLabels: Record<string, string> = { UNPAID: 'Unpaid', SETTLED: 'Paid', REFUNDED: 'Money returned' }
const tenderLabels: Record<string, string> = { CASH: 'Cash', UPI: 'UPI', CARD: 'Card', EXTERNAL: 'Other' }

function paymentLabel(order: { order_status: string; payment_status: string }) {
  if (order.order_status === 'CANCELLED' && order.payment_status === 'UNPAID') return 'Nothing to pay'
  return paymentStatusLabels[order.payment_status] ?? order.payment_status
}

function placeLabel(order: { table_label: string | null }) {
  return order.table_label ?? 'Takeaway'
}

// Order numbers restart each day, so lists show the day too.
function formatDay(day: string) {
  return new Date(`${day}T00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
}

function formatMoney(minor: number) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: minor % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(minor / 100)
}

function formatTime(moment: string, timeZone: string) {
  return new Date(moment).toLocaleString('en-IN', { timeZone, day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })
}

function DietMark({ diet }: { diet: MenuItem['diet'] }) {
  const [tone, label] = diet === 'VEG' ? ['veg', 'Veg'] : diet === 'NON_VEG' ? ['non-veg', 'Non-veg'] : ['unmarked', 'Not marked']
  return <span className={`diet-mark ${tone}`}><i aria-hidden="true" />{label}</span>
}

function KitchenItems({ items }: { items: KitchenItem[] }) {
  return (
    <div className="kds-items">
      {items.map((item, index) => (
        <div key={`${item.name}-${index}`}>
          <strong>{item.quantity}×</strong>
          <span>{item.name}{item.addons.map((addon) => <b key={addon}>+ {addon}</b>)}</span>
        </div>
      ))}
    </div>
  )
}

function LoginPage() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      await signInWithEmailAndPassword(auth, email, password)
      navigate('/', { replace: true })
    } catch {
      setError('Sign-in failed. Check the local dummy account and emulator status.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="login-page">
      <div className="ambient-orb orb-one" />
      <div className="ambient-orb orb-two" />
      <section className="login-card glass-panel" aria-labelledby="login-title">
        <div className="login-brand">
          <span className="brand-mark liquid-mark">B</span>
          <div>
            <p className="eyebrow">STAFF ACCESS</p>
            <h1 id="login-title">The Food Exchange</h1>
          </div>
        </div>
        <p className="muted">Sign in to the local café operations workspace.</p>
        <form onSubmit={handleSubmit}>
          <label htmlFor="email">Email</label>
          <input id="email" name="email" type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required />
          <label htmlFor="password">Password</label>
          <input id="password" name="password" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="primary-button liquid-button" disabled={submitting} type="submit">
            {submitting ? 'Signing in…' : 'Enter workspace'}
          </button>
        </form>
        <p className="login-note"><span className="live-dot" /> Emulator environment · staff sign-in only</p>
      </section>
    </main>
  )
}

function PageHeader({ eyebrow, title, action }: { eyebrow: string; title: string; action?: ReactNode }) {
  return (
    <header className="page-header">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
      </div>
      {action}
    </header>
  )
}

function MetricCard({ label, value, detail, tone, to }: { label: string; value: string; detail: string; tone?: 'cyan' | 'violet' | 'amber'; to?: string }) {
  return (
    <article className={`metric-card glass-panel ${tone ?? ''}`}>
      <span>{to ? <Link className="row-link" to={to}>{label}</Link> : label}</span>
      <strong>{value}</strong>
      <small>{detail}</small>
    </article>
  )
}

function OverviewPage({ user, permissions }: { user: User; permissions: readonly string[] }) {
  const canSeeOrders = permissions.includes('orders.read')
  const canSeeSales = permissions.includes('reports.financial.read')
  const kitchen = useApi<{ tickets: KitchenTicket[] }>('/api/kds/tickets', user).answer
  const unpaid = useApi<{ orders: CashCollectionOrder[] }>(canSeeOrders && '/api/cash-collection', user).answer
  const latest = useApi<{ orders: OrderRow[] }>(canSeeOrders && '/api/orders', user).answer
  const sales = useApi<{ summary: DaySummary }>(canSeeSales && '/api/reports/summary', user).answer

  const counts = kitchen?.data && countOrders(kitchen.data.tickets)
  const figure = (answer: { data: unknown } | null, value: number | string | null | undefined) => !answer ? '…' : answer.data ? String(value) : 'Not loaded'
  const failed = [kitchen, unpaid, latest, sales].some((answer) => answer && !answer.data)
  return (
    <section>
      <PageHeader eyebrow="TODAY" title="Overview" />
      {failed && <p className="notice glass-panel" role="alert">Some of this page could not be loaded. Check the internet and open the page again.</p>}
      <div className="metric-grid">
        <MetricCard label="Orders today" value={figure(kitchen, counts?.orders)} detail="Without cancelled orders" tone="cyan" />
        <MetricCard label="To cook" value={figure(kitchen, counts?.toCook)} detail="New, accepted or preparing" tone="amber" />
        <MetricCard label="Ready" value={figure(kitchen, counts?.ready)} detail="Waiting to be handed over" />
        {canSeeOrders && <MetricCard label="Unpaid orders" value={figure(unpaid, unpaid?.data?.orders.length)} detail="From any day" tone="amber" />}
        {canSeeSales && <MetricCard label="Money kept today" value={figure(sales, sales?.data && formatMoney(moneyRows(sales.data.summary.money).total.kept_minor))} detail="Opens Reports" tone="violet" to="/reports" />}
      </div>
      {canSeeOrders && (
        <article className="panel glass-panel">
          <div className="panel-heading"><h2>Latest orders</h2></div>
          <div className="compact-list">
            {latest?.data?.orders.slice(0, 5).map((order) => (
              <div className="compact-row" key={order.id}>
                <div><Link className="row-link" to={`/orders/${order.id}`}>{order.order_number} · {formatDay(order.business_day)}</Link><span>{placeLabel(order)}</span></div>
                <div className="align-right"><strong>{formatMoney(order.total_minor)}</strong><span className={`status-text ${order.payment_status.toLowerCase()}`}>{paymentLabel(order)}</span></div>
              </div>
            ))}
            {!latest?.data?.orders.length && <p className="empty-state">{!latest ? 'Loading…' : latest.data ? 'No orders yet. Create one in POS.' : 'Could not load the orders.'}</p>}
          </div>
        </article>
      )}
    </section>
  )
}

function POSPage({ user }: { user: User }) {
  const [categories, setCategories] = useState<MenuCategory[]>([])
  const [cart, setCart] = useState<POSLine[]>([])
  const [quote, setQuote] = useState<Quote | null>(null)
  const [tables, setTables] = useState<TableRow[]>([])
  const [place, setPlace] = useState<'' | 'DINE_IN' | 'TAKEAWAY'>('')
  const [tableId, setTableId] = useState('')
  const [placing, setPlacing] = useState(false)
  const [placed, setPlaced] = useState<{ id: string; orderNumber: string } | null>(null)
  const [message, setMessage] = useState('')

  useEffect(() => {
    void apiFetch<{ categories: MenuCategory[] }>('/api/menu', user)
      .then((data) => setCategories(data.categories))
      .catch(() => setMessage('Could not load the menu.'))
  }, [user])

  const loadTables = useCallback(() => apiFetch<{ tables: TableRow[] }>('/api/tables', user)
    .then((data) => setTables(data.tables.filter((table) => table.status !== 'OUT_OF_SERVICE')))
    .catch(() => setMessage('Could not load the tables.')), [user])
  // Runs each time Table is chosen, so "Busy" stays current.
  useEffect(() => { if (place === 'DINE_IN') void loadTables() }, [loadTables, place])

  const allItems = categories.flatMap((category) => category.items)
  const cartSubtotal = cart.reduce((sum, line) => sum + unitPrice(line) * line.quantity, 0)

  function unitPrice(line: POSLine) {
    return line.addons.reduce((sum, addon) => line.addonIds.includes(addon.id) ? sum + addon.priceMinor : sum, line.priceMinor)
  }

  // Prices, add-ons and sold-out items can change while the POS is open.
  async function refreshMenu() {
    const data = await apiFetch<{ categories: MenuCategory[] }>('/api/menu', user).catch(() => null)
    if (!data) return null
    const items = data.categories.flatMap((category) => category.items)
    setCategories(data.categories)
    setCart((current) => current.map((line) => {
      const item = items.find(({ id }) => id === line.id)
      return item ? { ...line, ...item, addonIds: line.addonIds.filter((id) => item.addons.some((addon) => addon.id === id)) } : line
    }))
    return items
  }

  // Any change needs a new server price, so the old quote is dropped.
  function updateLine(key: string, change: Partial<POSLine>) {
    if (placing) return
    setQuote(null)
    setCart((current) => current.map((line) => line.key === key ? { ...line, ...change } : line).filter((line) => line.quantity > 0))
  }

  function addItem(item: MenuItem) {
    if (placing) return
    const plain = cart.find((line) => line.id === item.id && line.addonIds.length === 0)
    if (plain) return updateLine(plain.key, { quantity: plain.quantity + 1 })
    setQuote(null)
    setCart((current) => [...current, { ...item, quantity: 1, key: crypto.randomUUID(), addonIds: [] }])
  }

  function toggleAddon(line: POSLine, addonId: string) {
    const addonIds = line.addonIds.includes(addonId) ? line.addonIds.filter((id) => id !== addonId) : [...line.addonIds, addonId]
    updateLine(line.key, { addonIds })
  }

  async function placeOrder() {
    if (!place) return setMessage('Choose a table or takeaway first.')
    if (place === 'DINE_IN' && !tableId) return setMessage('Choose which table first.')
    setPlacing(true)
    setPlaced(null)
    setMessage('')
    try {
      let current = quote
      if (!current) {
        current = await apiFetch<Quote>('/api/quotes', user, {
          method: 'POST',
          body: JSON.stringify({ lines: cart.map((item) => ({ itemId: item.id, quantity: item.quantity, addonIds: item.addonIds })) }),
        })
        setQuote(current)
        if (current.totalMinor !== cartSubtotal) {
          await refreshMenu()
          setMessage(`The total is now ${formatMoney(current.totalMinor)}. Check it, then press Place order again.`)
          return
        }
      }
      const result = await apiFetch<{ id: string; orderNumber: string; tableLabel: string | null }>('/api/orders', user, {
        method: 'POST',
        body: JSON.stringify({ quoteId: current.quoteId, channel: place, ...(place === 'DINE_IN' ? { tableId } : {}) }),
      })
      setMessage(`Order ${result.orderNumber} · ${result.tableLabel ?? 'Takeaway'} sent to the kitchen.`)
      setPlaced(result)
      setCart([])
      setQuote(null)
      setPlace('')
      setTableId('')
      void refreshMenu()
    } catch (error) {
      // An earlier press may have saved the order. Keeping the quote until it expires makes a retry safe.
      if (!(error instanceof ApiError) || error.status >= 500) {
        setMessage('No answer from the server. Press Place order again before changing the cart, so it is not sent twice.')
        return
      }
      if (error.code === 'TABLE_UNAVAILABLE') {
        setTableId('')
        void loadTables()
        setMessage('That table is out of service. Choose another one.')
      } else if (error.code === 'QUOTE_EXPIRED') {
        setQuote(null)
        setMessage('The price check ran out. Press Place order again.')
      } else {
        // With a quote from an earlier press the order may be saved already, so that quote stays unless the server says it is not.
        const items = !quote || error.code === 'ITEM_UNAVAILABLE' ? await refreshMenu() : null
        if (items) setQuote(null)
        const missing = items ? missingFromMenu(cart, items) : []
        setMessage(missing.length > 0
          ? `Not available any more: ${missing.join(', ')}. Change the order, then press Place order again.`
          : 'The order was not accepted. An item may be sold out. Remove it and try again.')
      }
    } finally {
      setPlacing(false)
    }
  }

  return (
    <section>
      <PageHeader eyebrow="POINT OF SALE" title="Create order" />
      <div className="pos-layout">
        <article className="panel glass-panel menu-browser">
          <div className="panel-heading"><div><p className="eyebrow">MENU</p><h2>Available items</h2></div></div>
          <div className="item-grid">
            {allItems.filter((item) => item.status === 'AVAILABLE').map((item) => (
              <button className="menu-item-card" key={item.id} type="button" onClick={() => addItem(item)}>
                <DietMark diet={item.diet} />
                <strong>{item.name}</strong>
                <small>{formatMoney(item.priceMinor)}</small>
              </button>
            ))}
          </div>
        </article>
        <aside className="panel glass-panel cart-panel">
          <div className="panel-heading"><div><p className="eyebrow">CURRENT SALE</p><h2>Cart</h2></div><span className="count-badge">{cart.reduce((sum, line) => sum + line.quantity, 0)}</span></div>
          <div className="cart-lines">
            {cart.map((line) => (
              <div className="cart-row" key={line.key}>
                <div><strong>{line.name}</strong><span>{formatMoney(unitPrice(line))}</span></div>
                <div className="quantity-control">
                  <button type="button" aria-label={`One less ${line.name}`} onClick={() => updateLine(line.key, { quantity: line.quantity - 1 })}>−</button>
                  <span>{line.quantity}</span>
                  <button type="button" aria-label={`One more ${line.name}`} onClick={() => updateLine(line.key, { quantity: line.quantity + 1 })}>+</button>
                </div>
                {line.addons.length > 0 && (
                  <fieldset className="addon-options">
                    <legend className="sr-only">Add-ons for {line.name}</legend>
                    {line.addons.map((addon) => (
                      <label key={addon.id}>
                        <input type="checkbox" checked={line.addonIds.includes(addon.id)} onChange={() => toggleAddon(line, addon.id)} />
                        {addon.name} +{formatMoney(addon.priceMinor)}
                      </label>
                    ))}
                  </fieldset>
                )}
              </div>
            ))}
            {cart.length === 0 && <p className="empty-state">Select menu items to begin.</p>}
          </div>
          <fieldset className="place-options">
            <legend>Where is this order for?</legend>
            <label><input type="radio" name="place" checked={place === 'DINE_IN'} onChange={() => setPlace('DINE_IN')} />Table</label>
            <label><input type="radio" name="place" checked={place === 'TAKEAWAY'} onChange={() => setPlace('TAKEAWAY')} />Takeaway</label>
          </fieldset>
          {place === 'DINE_IN' && (
            <fieldset className="place-options">
              <legend>Which table?</legend>
              {tables.map((table) => (
                <label key={table.id}>
                  <input type="radio" name="table" checked={tableId === table.id} onChange={() => setTableId(table.id)} />
                  <span>{table.label}{table.status !== 'AVAILABLE' && <small>{tableStatusLabels[table.status]}</small>}</span>
                </label>
              ))}
            </fieldset>
          )}
          <div className="cart-total">
            <span>Subtotal</span><strong>{formatMoney(quote?.subtotalMinor ?? cartSubtotal)}</strong>
            <span>Tax</span><strong>{formatMoney(quote?.taxMinor ?? 0)}</strong>
            <span className="grand-total">Total</span><strong className="grand-total">{formatMoney(quote?.totalMinor ?? cartSubtotal)}</strong>
          </div>
          <div role="status">{message && <p className="notice glass-panel">{message}</p>}</div>
          {placed && <Link className="quiet-button take-payment" to={`/orders/${placed.id}`}>Take payment for {placed.orderNumber}</Link>}
          <button className="primary-button liquid-button full-width" type="button" onClick={() => void placeOrder()} disabled={cart.length === 0 || placing}>{placing ? 'Placing order…' : 'Place order'}</button>
        </aside>
      </div>
    </section>
  )
}

function OrdersPage({ user }: { user: User }) {
  const [orders, setOrders] = useState<OrderRow[]>([])
  const [filter, setFilter] = useState('ALL')
  useEffect(() => {
    void apiFetch<{ orders: OrderRow[] }>('/api/orders', user).then((data) => setOrders(data.orders)).catch(() => setOrders([]))
  }, [user])
  const filtered = orders.filter((order) => filter === 'ALL' || order.order_status === filter)
  return (
    <section>
      <PageHeader eyebrow="ORDER MANAGEMENT" title="Orders" action={
        <select className="filter-select" value={filter} onChange={(event) => setFilter(event.target.value)}>
          <option value="ALL">All statuses</option><option value="PLACED">Placed</option><option value="COMPLETED">Completed</option><option value="CANCELLED">Cancelled</option>
        </select>
      } />
      <article className="panel glass-panel table-panel">
        <div className="responsive-table">
          <div className="table-head"><span>Order</span><span>Table</span><span>Kitchen</span><span>Payment</span><span>Total</span></div>
          {filtered.map((order) => (
            <div className="table-row" key={order.id}>
              <Link className="row-link" to={`/orders/${order.id}`}>{order.order_number} · {formatDay(order.business_day)}</Link><span>{placeLabel(order)}</span><span className={`status-chip${order.order_status === 'CANCELLED' ? ' cancelled' : ''}`}>{kitchenStatusLabels[order.kitchen_status] ?? order.kitchen_status}</span><span className="status-chip">{paymentLabel(order)}</span><strong>{formatMoney(order.total_minor)}</strong>
            </div>
          ))}
          {filtered.length === 0 && <p className="empty-state">No matching orders.</p>}
        </div>
      </article>
    </section>
  )
}

const kitchenSteps: Record<string, { next: string; label: string }> = {
  NEW: { next: 'ACCEPTED', label: 'Accept' },
  ACCEPTED: { next: 'PREPARING', label: 'Start' },
  PREPARING: { next: 'READY', label: 'Ready' },
  READY: { next: 'SERVED', label: 'Handed over' },
}

function ring(sound: AudioContext) {
  for (const [pitch, wait] of [[880, 0], [1175, .22]]) {
    const start = sound.currentTime + wait
    const note = sound.createOscillator()
    const volume = sound.createGain()
    note.frequency.value = pitch
    volume.gain.setValueAtTime(.5, start)
    volume.gain.exponentialRampToValueAtTime(.001, start + .4)
    note.connect(volume).connect(sound.destination)
    note.start(start)
    note.stop(start + .4)
  }
}

function KitchenPage({ user, canStep }: { user: User; canStep: boolean }) {
  const [tickets, setTickets] = useState<KitchenTicket[] | null>(null)
  const [message, setMessage] = useState('')
  const [stale, setStale] = useState('')
  const [saving, setSaving] = useState(false)
  const [settling, setSettling] = useState(false)
  const [soundOn, setSoundOn] = useState(false)
  const sound = useRef<AudioContext | null>(null)
  const latest = useRef({ asked: 0, shown: 0, at: 0, tickets: [] as KitchenTicket[] })

  const load = useCallback(async () => {
    const now = latest.current
    const turn = ++now.asked
    const data = await apiFetch<{ tickets: KitchenTicket[] }>('/api/kds/tickets', user, { signal: AbortSignal.timeout(10_000) }).catch(() => null)
    // A slow, older answer never replaces a newer one.
    if (!data || turn < now.shown) return
    if (sound.current?.state === 'running' && needsSound(now.tickets, data.tickets)) ring(sound.current)
    if (cardsMoved(now.tickets, data.tickets)) setSettling(true)
    Object.assign(now, { shown: turn, at: Date.now(), tickets: data.tickets })
    setTickets(data.tickets)
    setStale('')
  }, [user])

  useEffect(() => {
    let openedAt = Date.now()
    const tick = () => {
      if (document.hidden) return
      const { at } = latest.current
      if (Date.now() - Math.max(at, openedAt) > 12_000) {
        setStale(at ? `Not updating since ${new Date(at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}.` : 'Could not load the orders.')
      }
      void load()
    }
    const onOpen = () => { openedAt = Date.now(); tick() }
    tick()
    const timer = setInterval(tick, 5_000)
    document.addEventListener('visibilitychange', onOpen)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', onOpen) }
  }, [load])

  // Long enough to read; after that it could describe an order that has left.
  useEffect(() => {
    if (!message) return
    const timer = setTimeout(() => setMessage(''), 15_000)
    return () => clearTimeout(timer)
  }, [message])

  // A message bar pushes the cards up or down.
  useEffect(() => setSettling(true), [stale, message])

  // Buttons rest for half a second after cards change, so a second tap cannot land on the next step.
  useEffect(() => {
    if (!settling) return
    const timer = setTimeout(() => setSettling(false), 500)
    return () => clearTimeout(timer)
  }, [settling, tickets])

  useEffect(() => () => { void sound.current?.close(); sound.current = null }, [])

  async function toggleSound() {
    if (soundOn) return void sound.current?.suspend()
    if (!sound.current) {
      const context = new AudioContext()
      // The button always shows what the browser is really doing.
      context.onstatechange = () => setSoundOn(context.state === 'running')
      sound.current = context
    }
    await sound.current.resume()
    ring(sound.current)
  }

  async function step(ticket: KitchenTicket, status: string) {
    setSaving(true)
    setMessage('')
    try {
      await apiFetch(`/api/kds/tickets/${ticket.id}/transitions`, user, { method: 'POST', body: JSON.stringify({ status }), signal: AbortSignal.timeout(10_000) })
    } catch (error) {
      setMessage(error instanceof ApiError && error.status === 409
        ? `${ticket.order_number} was already changed. Its card shows the latest step.`
        : `No answer for ${ticket.order_number}. Check its card before you press again.`)
    }
    await load()
    setSaving(false)
  }

  const active = tickets?.filter((ticket) => !ticket.done) ?? []
  const finished = tickets?.filter((ticket) => ticket.done).reverse() ?? []
  const { toCook, ready } = countOrders(active)
  return (
    <section>
      <PageHeader eyebrow={canStep ? 'MAIN STATION' : 'KITCHEN · READ ONLY'} title={canStep ? 'Kitchen display' : 'Kitchen orders'}
        action={canStep && <button className={soundOn ? 'quiet-button' : 'primary-button'} onClick={() => void toggleSound()}>{soundOn ? 'Turn off sound' : 'Turn on sound'}</button>} />
      {stale && <p className="notice glass-panel kds-stale" role="alert">{stale} Check the internet. This page keeps trying.</p>}
      {message && <p className="notice glass-panel" role="status">{message}</p>}
      <p className="kds-count" role="status">{tickets ? `${toCook} to cook, ${ready} ready` : 'Loading…'}</p>
      <div className="kds-grid">
        {active.map((ticket) => {
          const cancelled = ticket.status === 'CANCELLED'
          const late = isLate(ticket)
          const nextStep = canStep && kitchenSteps[ticket.status]
          return (
            <article className={`kds-card glass-panel${cancelled ? ' cancelled' : late ? ' late' : ''}`} key={ticket.order_number}>
              <div className="kds-card-head"><h2>{ticket.order_number} · {placeLabel(ticket)}</h2><span className={`status-chip${cancelled ? ' cancelled' : ''}`}>{kitchenStatusLabels[ticket.status] ?? ticket.status}</span></div>
              {cancelled
                ? <p className="kds-wait">Do not cook</p>
                : ticket.waiting_minutes !== undefined && <p className="kds-wait">{ticket.waiting_minutes === 0 ? 'Just now' : `${ticket.waiting_minutes} min`}{late && ' · Late'}</p>}
              <KitchenItems items={ticket.items} />
              {nextStep && <button className="primary-button" disabled={saving || settling} onClick={() => void step(ticket, nextStep.next)}>{nextStep.label}<span className="sr-only"> {ticket.order_number}</span></button>}
            </article>
          )
        })}
      </div>
      {tickets && active.length === 0 && <article className="panel glass-panel"><p className="empty-state">Nothing to cook. New orders appear here by themselves.</p></article>}
      {finished.length > 0 && (
        <details className="panel glass-panel kds-finished">
          <summary>Finished today ({finished.length})</summary>
          {finished.map((ticket) => (
            <div key={ticket.order_number}>
              <strong>{ticket.order_number} · {placeLabel(ticket)}</strong>
              <span>{ticket.items.map((item) => `${item.quantity}× ${[item.name, ...item.addons].join(' + ')}`).join(', ')}</span>
              <span className={`status-chip${ticket.status === 'CANCELLED' ? ' cancelled' : ''}`}>{kitchenStatusLabels[ticket.status] ?? ticket.status}</span>
            </div>
          ))}
        </details>
      )}
    </section>
  )
}

type AddonRow = { id: string; name: string; priceMinor: number; active: boolean; version: number; categoryIds: string[]; itemIds: string[] }
type MenuRequest = { path: string; method: 'POST' | 'PATCH'; body: object }
type MenuFormProps = { user: User; onSaved: () => void; onClose: () => void }

const menuProblems: Record<string, string> = {
  NAME_TAKEN: 'That name is already used. If you cannot see it on this page, it is hidden. Open the hidden one and choose Show again.',
  CHANGED: 'Someone else changed this while it was open here. Nothing was saved and your typing is still here. Close this and open it again to see their change.',
  VALIDATION_ERROR: 'Nothing was saved. Check the name and the price. The highest price is ₹1,00,000.',
}
const menuProblem = (error: unknown) => menuProblems[error instanceof ApiError ? error.code ?? '' : '']
  ?? 'No answer that it was saved. Check the connection, then try again.'

const sendMenu = (user: User, { path, method, body }: MenuRequest) =>
  apiFetch(path, user, { method, body: JSON.stringify(body), signal: AbortSignal.timeout(10_000) })

// `read` turns the typed form into a request, or into a message about what is missing.
function MenuDialog({ title, visibility, read, children, user, onSaved, onClose }: MenuFormProps & {
  title: string
  visibility?: { label: string; request: MenuRequest }
  read: (data: FormData) => MenuRequest | string
  children: ReactNode
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const typed = useRef(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  useLayoutEffect(() => {
    const element = dialog.current
    element?.showModal()
    // Closing gives the focus back to the button that opened it.
    return () => element?.close()
  }, [])
  const mayLeave = () => !typed.current || window.confirm('Leave without saving what you typed?')

  async function send(request: MenuRequest | string) {
    if (typeof request === 'string') return setProblem(request)
    setBusy(true)
    setProblem('')
    try {
      await sendMenu(user, request)
      onSaved()
    } catch (error) {
      setProblem(menuProblem(error))
      setBusy(false)
    }
  }

  return (
    <dialog
      className="menu-dialog"
      ref={dialog}
      aria-labelledby="menu-dialog-title"
      onCancel={(event) => { event.preventDefault(); if (!busy && mayLeave()) onClose() }}
      onClose={() => { if (dialog.current && !dialog.current.open) onClose() }}
    >
      <form onInput={() => { typed.current = true }} onSubmit={(event) => { event.preventDefault(); void send(read(new FormData(event.currentTarget))) }}>
        <h2 id="menu-dialog-title">{title}</h2>
        {children}
        {problem && <p className="form-problem" role="alert">{problem}</p>}
        <div className="button-row">
          <button className="primary-button" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
          <button className="quiet-button" type="button" disabled={busy} onClick={() => { if (mayLeave()) onClose() }}>Cancel</button>
          {visibility && <button className="quiet-button" type="button" disabled={busy} onClick={() => { if (mayLeave()) void send(visibility.request) }}>{visibility.label}</button>}
        </div>
      </form>
    </dialog>
  )
}

function NameAndPrice({ name, priceMinor }: { name?: string; priceMinor?: number }) {
  return (
    <>
      <label className="field-label">Name
        <input name="name" defaultValue={name} maxLength={80} pattern=".*\S.*" title="Write a name" required autoComplete="off" />
      </label>
      <label className="field-label">Price in rupees
        <input name="price" defaultValue={priceMinor === undefined ? '' : priceMinor / 100} inputMode="decimal" required autoComplete="off" />
        {priceMinor !== undefined && <small>Price now: {formatMoney(priceMinor)}. Orders already placed keep their price.</small>}
      </label>
    </>
  )
}

function ItemForm({ item, categoryId, categories, ...props }: MenuFormProps & { item?: MenuItem; categoryId?: string; categories: MenuCategory[] }) {
  const [category, setCategory] = useState(categoryId ?? '')
  const path = item ? `/api/menu/items/${item.id}` : '/api/menu/items'
  function read(data: FormData): MenuRequest | string {
    const priceMinor = parseRupees(String(data.get('price')))
    if (!priceMinor) return 'Type the price in rupees above 0, such as 149 or 149.50.'
    return {
      path,
      method: item ? 'PATCH' : 'POST',
      body: {
        name: data.get('name'), description: data.get('description'), priceMinor, diet: data.get('diet'), version: item?.version,
        ...(category === 'new' ? { categoryName: data.get('categoryName') } : { categoryId: category }),
      },
    }
  }
  const visibility = item && (item.status === 'PAUSED'
    ? { label: 'Show again', request: { path, method: 'PATCH' as const, body: { from: 'PAUSED', status: 'AVAILABLE' } } }
    : { label: 'Hide item', request: { path, method: 'PATCH' as const, body: { from: item.status, status: 'PAUSED' } } })
  return (
    <MenuDialog {...props} title={item ? `Edit ${item.name}` : 'New item'} read={read} visibility={visibility}>
      <NameAndPrice name={item?.name} priceMinor={item?.priceMinor} />
      <label className="field-label">Category
        <select value={category} onChange={(event) => setCategory(event.target.value)} required>
          <option value="" disabled>Choose a category</option>
          {categories.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          <option value="new">New category…</option>
        </select>
      </label>
      {category === 'new' && (
        <label className="field-label">Name of the new category
          <input name="categoryName" maxLength={80} pattern=".*\S.*" title="Write a name" required autoComplete="off" />
        </label>
      )}
      <fieldset className="place-options">
        <legend>Veg or non-veg{item && !item.diet && ' (not marked yet)'}</legend>
        <label><input type="radio" name="diet" value="VEG" defaultChecked={item?.diet === 'VEG'} required={!item || Boolean(item.diet)} />Veg</label>
        <label><input type="radio" name="diet" value="NON_VEG" defaultChecked={item?.diet === 'NON_VEG'} />Non-veg</label>
      </fieldset>
      <label className="field-label">Description (optional)
        <input name="description" defaultValue={item?.description} maxLength={300} autoComplete="off" />
      </label>
    </MenuDialog>
  )
}

function CategoryForm({ category, ...props }: MenuFormProps & { category: MenuCategory }) {
  return (
    <MenuDialog {...props} title={`Rename ${category.name}`} read={(data) => ({ path: `/api/menu/categories/${category.id}`, method: 'PATCH', body: { name: data.get('name') } })}>
      <label className="field-label">Name
        <input name="name" defaultValue={category.name} maxLength={80} pattern=".*\S.*" title="Write a name" required autoComplete="off" />
      </label>
    </MenuDialog>
  )
}

function AddonForm({ addon, categories, ...props }: MenuFormProps & { addon?: AddonRow; categories: MenuCategory[] }) {
  const path = addon ? `/api/menu/addons/${addon.id}` : '/api/menu/addons'
  const items = categories.flatMap((category) => category.items.filter((item) => item.status !== 'PAUSED'))
  // Places that are not on this form stay as they are.
  const chosen = (data: FormData, field: string, shown: { id: string }[], before: string[] = []) =>
    [...data.getAll(field), ...before.filter((id) => !shown.some((place) => place.id === id))]
  function read(data: FormData): MenuRequest | string {
    const priceMinor = parseAddonRupees(String(data.get('price')))
    if (priceMinor === null) return 'Type the price in rupees, such as 20. Type 0 when it is free.'
    const categoryIds = chosen(data, 'categoryIds', categories, addon?.categoryIds)
    const itemIds = chosen(data, 'itemIds', items, addon?.itemIds)
    if (categoryIds.length + itemIds.length === 0) return 'Choose at least one category or item where it is offered.'
    return { path, method: addon ? 'PATCH' : 'POST', body: { name: data.get('name'), priceMinor, categoryIds, itemIds, version: addon?.version } }
  }
  const visibility = addon && { label: addon.active ? 'Hide add-on' : 'Show again', request: { path, method: 'PATCH' as const, body: { active: !addon.active } } }
  return (
    <MenuDialog {...props} title={addon ? `Edit ${addon.name}` : 'New add-on'} read={read} visibility={visibility}>
      <NameAndPrice name={addon?.name} priceMinor={addon?.priceMinor} />
      <fieldset className="place-options">
        <legend>Offered on every item in</legend>
        {categories.map(({ id, name }) => <label key={id}><input type="checkbox" name="categoryIds" value={id} defaultChecked={addon?.categoryIds.includes(id)} />{name}</label>)}
      </fieldset>
      <details open={Boolean(addon?.itemIds.length)}>
        <summary>Or only on single items</summary>
        <fieldset className="place-options">
          <legend>Offered on</legend>
          {items.map(({ id, name }) => <label key={id}><input type="checkbox" name="itemIds" value={id} defaultChecked={addon?.itemIds.includes(id)} />{name}</label>)}
        </fieldset>
      </details>
    </MenuDialog>
  )
}

function MenuPage({ user, canEdit }: { user: User; canEdit: boolean }) {
  const [categories, setCategories] = useState<MenuCategory[]>([])
  const [addons, setAddons] = useState<AddonRow[]>([])
  const [message, setMessage] = useState('')
  const [form, setForm] = useState<ReactNode>(null)
  const refresh = useCallback(() => Promise.all([
    apiFetch<{ categories: MenuCategory[] }>('/api/menu', user),
    canEdit ? apiFetch<{ addons: AddonRow[] }>('/api/menu/addons', user) : { addons: [] },
  ]).then(([menu, extras]) => {
    setCategories(menu.categories)
    setAddons(extras.addons)
  }).catch(() => setMessage('Could not load the menu. What you see here may be old.')), [user, canEdit])
  useEffect(() => { void refresh() }, [refresh])

  const formProps = {
    user,
    onSaved: () => { setForm(null); setMessage('Saved.'); void refresh() },
    onClose: () => { setForm(null); void refresh() },
  }
  function openForm(next: ReactNode) {
    setMessage('')
    setForm(next)
  }
  async function toggleItem(item: MenuItem) {
    setMessage('')
    const status = item.status === 'AVAILABLE' ? 'SOLD_OUT' : 'AVAILABLE'
    await sendMenu(user, { path: `/api/menu/items/${item.id}`, method: 'PATCH', body: { from: item.status, status } })
      .catch((error) => setMessage(`${item.name}: ${error instanceof ApiError && error.code === 'CHANGED' ? 'someone else changed this. Look again.' : menuProblem(error)}`))
    await refresh()
  }

  const row = (item: MenuItem, category: MenuCategory) => (
    <div className="menu-manager-row" key={item.id}>
      <div><strong>{item.name}</strong>{item.description && <span>{item.description}</span>}<DietMark diet={item.diet} />{item.addons.length > 0 && <span>Add-ons: {item.addons.map((addon) => `${addon.name} ${formatMoney(addon.priceMinor)}`).join(', ')}</span>}</div>
      <strong>{formatMoney(item.priceMinor)}</strong>
      <div className="row-buttons">
        {item.status !== 'PAUSED' && <button className={item.status === 'AVAILABLE' ? 'status-button available' : 'status-button blocked'} type="button" aria-label={`${item.name}: ${menuStatusLabels[item.status] ?? item.status}`} disabled={!canEdit} onClick={() => void toggleItem(item)}>{menuStatusLabels[item.status] ?? item.status}</button>}
        {canEdit && <button className="quiet-button" type="button" aria-label={`Edit ${item.name}`} onClick={() => openForm(<ItemForm {...formProps} item={item} categoryId={category.id} categories={categories} />)}>Edit</button>}
      </div>
    </div>
  )
  const shown = categories.map((category) => ({ category, items: category.items.filter((item) => item.status !== 'PAUSED') })).filter(({ items }) => items.length > 0)
  const hidden = categories.flatMap((category) => category.items.filter((item) => item.status === 'PAUSED').map((item) => row(item, category)))

  return (
    <section>
      <PageHeader eyebrow="MENU MANAGEMENT" title="Menu" action={(
        <div className="row-buttons">
          <button className="quiet-button" type="button" onClick={() => { setMessage(''); void refresh() }}>Refresh</button>
          {canEdit && <button className="primary-button" type="button" onClick={() => openForm(<ItemForm {...formProps} categories={categories} />)}>Add item</button>}
        </div>
      )} />
      <div role="status">{message && <p className="notice glass-panel">{message}</p>}</div>
      <div className="menu-management">
        {shown.map(({ category, items }) => (
          <article className="panel glass-panel" key={category.id}>
            <div className="panel-heading"><div><p className="eyebrow">CATEGORY</p><h2>{category.name}</h2></div>{canEdit && <button className="quiet-button" type="button" aria-label={`Rename ${category.name}`} onClick={() => openForm(<CategoryForm {...formProps} category={category} />)}>Rename</button>}</div>
            {items.map((item) => row(item, category))}
          </article>
        ))}
        {canEdit && (
          <article className="panel glass-panel">
            <div className="panel-heading"><div><p className="eyebrow">EXTRAS</p><h2>Add-ons</h2></div><button className="quiet-button" type="button" onClick={() => openForm(<AddonForm {...formProps} categories={categories} />)}>New add-on</button></div>
            {addons.map((addon) => (
              <div className="menu-manager-row" key={addon.id}>
                <div><strong>{addon.name}</strong>{!addon.active && <span>Hidden</span>}</div>
                <strong>{formatMoney(addon.priceMinor)}</strong>
                <button className="quiet-button" type="button" aria-label={`Edit ${addon.name}`} onClick={() => openForm(<AddonForm {...formProps} addon={addon} categories={categories} />)}>Edit</button>
              </div>
            ))}
          </article>
        )}
        {hidden.length > 0 && (
          <article className="panel glass-panel">
            <div className="panel-heading"><div><p className="eyebrow">NOT ON THE POS</p><h2>Hidden items</h2></div></div>
            {hidden}
          </article>
        )}
      </div>
      {form}
    </section>
  )
}

function TablesPage({ user }: { user: User }) {
  const [tables, setTables] = useState<TableRow[]>([])
  const [message, setMessage] = useState('')
  const load = useCallback(() => apiFetch<{ tables: TableRow[] }>('/api/tables', user), [user])
  const refresh = useCallback(async () => {
    await load().then((data) => setTables(data.tables)).catch(() => setMessage('Could not load tables'))
  }, [load])
  useEffect(() => {
    let active = true
    void load().then((data) => {
      if (active) setTables(data.tables)
    }).catch(() => {
      if (active) setMessage('Could not load tables')
    })
    return () => { active = false }
  }, [load])
  async function updateTable(table: TableRow) {
    const status = table.status === 'AVAILABLE' ? 'OCCUPIED' : 'AVAILABLE'
    await apiFetch(`/api/tables/${table.id}`, user, { method: 'PATCH', body: JSON.stringify({ status }) }).catch(() => setMessage('Could not update table'))
    await refresh()
  }
  return (
    <section>
      <PageHeader
        eyebrow="TABLES & QR"
        title="Dining area"
        action={publicQrRoutesEnabled && <a className="primary-button liquid-button" href="/qr/demo" target="_blank" rel="noreferrer">Open demo QR menu</a>}
      />
      {message && <p className="notice glass-panel">{message}</p>}
      <div className="table-grid">
        {tables.map((table) => (
          <article className="table-card glass-panel" key={table.id}>
            <div className="table-visual">{table.label}</div>
            <div><p className="eyebrow">{tableStatusLabels[table.status] ?? table.status}</p><h2>{table.label}</h2><span>{table.capacity ? `${table.capacity} seats` : 'Seats not set'}</span></div>
            <button className="quiet-button" onClick={() => void updateTable(table)}>{table.status === 'AVAILABLE' ? 'Seat table' : table.status === 'OUT_OF_SERVICE' ? 'Put back in service' : 'Clear table'}</button>
          </article>
        ))}
      </div>
    </section>
  )
}

function PaymentsPage({ user }: { user: User }) {
  const [orders, setOrders] = useState<CashCollectionOrder[]>([])
  const [message, setMessage] = useState('Loading…')
  useEffect(() => {
    void apiFetch<{ orders: CashCollectionOrder[] }>('/api/cash-collection', user).then((data) => {
      setOrders(data.orders)
      setMessage(data.orders.length === 0 ? 'Every order is paid.' : '')
    }).catch(() => setMessage('Could not load the unpaid orders. Reload the page.'))
  }, [user])
  return (
    <section>
      <PageHeader eyebrow="COUNTER COLLECTION" title="Payments" />
      <article className="panel glass-panel table-panel">
        <p className="muted">Orders still to be paid. For paid and cancelled orders, open Orders.</p>
        {orders.map((order) => (
          <div className="payment-row" key={order.id}>
            <div><strong>{order.order_number}</strong><span>{placeLabel(order)} · {formatDay(order.business_day)}</span></div>
            <strong>{formatMoney(order.amount_due_minor)} due</strong>
            <Link className="primary-button" to={`/orders/${order.id}`} aria-label={`Take payment for ${order.order_number}`}>Take payment</Link>
          </div>
        ))}
        <p className="empty-state" role="status">{message}</p>
      </article>
    </section>
  )
}

// Asks for a reason before something that cannot be brought back.
function ReasonForm({ title, note, returned, required, confirmLabel, keepLabel, busy, onConfirm, onClose }: {
  title: string
  note: string
  returned?: string
  required: boolean
  confirmLabel: string
  keepLabel: string
  busy: boolean
  onConfirm: (reason: string) => void
  onClose: () => void
}) {
  const [reason, setReason] = useState('')
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => { input.current?.focus() }, [])
  return (
    <form className="reason-form" onSubmit={(event) => { event.preventDefault(); onConfirm(reason) }}>
      <strong>{title}</strong>
      <p className="muted">{note}</p>
      <label className="field-label">{required ? 'Reason' : 'Reason (optional)'}
        <input ref={input} value={reason} onChange={(event) => setReason(event.target.value)} maxLength={200} pattern={required ? '.*\\S.*' : undefined} title="Write a short reason" required={required} />
      </label>
      {returned && <label className="check-label" key={returned}><input type="checkbox" required />{returned}</label>}
      <div className="button-row">
        <button className="danger-button" type="submit" disabled={busy}>{confirmLabel}</button>
        <button className="quiet-button" type="button" onClick={onClose} disabled={busy}>{keepLabel}</button>
      </div>
    </form>
  )
}

const orderProblems: Record<string, string> = {
  AMOUNT_TOO_HIGH: 'That is more than what is still to pay. Nothing was recorded.',
  ORDER_CANCELLED: 'This order is already cancelled. Nothing was recorded.',
  MANAGER_REQUIRED: 'The kitchen has accepted this order or money was taken. Only a manager or owner can cancel it now.',
  REASON_REQUIRED: 'The kitchen has accepted this order. Write a reason to cancel it.',
  RETURN_MISMATCH: 'The payments on this order have changed. Check the amount, then try again.',
}

// The key starts a fresh page for each order, so one order's amounts never stay for the next.
function OrderRoute({ user, permissions }: { user: User; permissions: readonly string[] }) {
  const { orderId } = useParams()
  return <OrderPage key={orderId} orderId={orderId} user={user} permissions={permissions} />
}

function OrderPage({ orderId, user, permissions }: { orderId: string | undefined; user: User; permissions: readonly string[] }) {
  const [order, setOrder] = useState<OrderDetail | null>(null)
  const [message, setMessage] = useState('')
  const [amount, setAmount] = useState<string | null>(null)
  const [asking, setAsking] = useState('')
  const [busy, setBusy] = useState(false)
  // The same key is sent until this page shows what was saved, so a retry cannot count twice.
  const paymentKey = useRef(crypto.randomUUID())

  const load = useCallback(() => apiFetch<{ order: OrderDetail }>(`/api/orders/${orderId}`, user)
    // Shown at once, so the bill is up to date when printing starts.
    .then((data) => { flushSync(() => setOrder(data.order)); return true })
    .catch(() => false), [orderId, user])
  useEffect(() => { void load().then((loaded) => { if (!loaded) setMessage('Could not load this order. Reload the page.') }) }, [load])

  async function send<T>(path: string, body: object, done: (reply: T) => string) {
    setBusy(true)
    setMessage('')
    let result: string
    let answered = true
    let saved = false
    try {
      result = done(await apiFetch<T>(`/api/orders/${orderId}${path}`, user, { method: 'POST', body: JSON.stringify(body) }))
      saved = true
      setAsking('')
    } catch (error) {
      answered = error instanceof ApiError && error.status < 500
      result = orderProblems[error instanceof ApiError ? error.code ?? '' : ''] ?? 'That was not accepted. Reload the page and try again.'
    }
    const loaded = await load()
    if (saved && loaded) {
      paymentKey.current = crypto.randomUUID()
      setAmount(null)
    }
    if (!answered) {
      result = loaded
        ? 'The connection dropped. This page now shows what was saved. Check it before you press again.'
        : 'No answer from the server. Press the same button again. It will not be counted twice.'
    } else if (!loaded) {
      result += ' This page could not be refreshed. Reload it before you do anything else.'
    }
    setMessage(result)
    setBusy(false)
  }

  if (!order) return <section><PageHeader eyebrow="ORDER" title="Order" /><p className="notice glass-panel" role="status">{message || 'Loading…'}</p></section>

  const cancelled = order.order_status === 'CANCELLED'
  const paidMinor = order.payments.reduce((sum, payment) => sum + (payment.state === 'SETTLED' ? payment.amount_minor : 0), 0)
  const dueMinor = cancelled ? 0 : order.total_minor - paidMinor
  const typed = amount ?? String(dueMinor / 100)
  const isEarly = order.kitchen_status === 'NEW' && paidMinor === 0

  async function printBill() {
    setBusy(true)
    const loaded = await load()
    setBusy(false)
    setMessage(loaded ? '' : 'The bill was not printed, because the latest payments could not be checked. Try again.')
    if (loaded) window.print()
  }

  function takePayment(tenderType: 'CASH' | 'UPI') {
    const amountMinor = parseRupees(typed)
    if (!amountMinor) return setMessage('Type the amount in rupees, such as 520 or 520.50.')
    if (amountMinor > dueMinor) return setMessage(orderProblems.AMOUNT_TOO_HIGH)
    void send<{ tenderType: string; amountMinor: number; duplicate?: boolean }>('/tenders', { tenderType, amountMinor, idempotencyKey: paymentKey.current }, (reply) => {
      const payment = `${tenderLabels[reply.tenderType]} ${formatMoney(reply.amountMinor)}`
      return reply.duplicate ? `${payment} was already recorded. Nothing new was added. Check what is still to pay.` : `${payment} recorded.`
    })
  }

  return (
    <section className="order-page">
      <PageHeader eyebrow={`${placeLabel(order)} · ${formatTime(order.created_at, order.cafe.timezone)}`} title={`Order ${order.order_number}`} action={<Link className="quiet-button" to="/orders">All orders</Link>} />
      {cancelled && <p className="notice glass-panel cancelled"><strong>Cancelled</strong>{order.cancel_reason && ` · ${order.cancel_reason}`}</p>}
      <div className="order-layout">
        <article className="panel glass-panel">
          <div className="panel-heading"><h2>Items</h2><span className={`status-chip${cancelled ? ' cancelled' : ''}`}>{kitchenStatusLabels[order.kitchen_status] ?? order.kitchen_status}</span></div>
          {order.items.map((item, index) => (
            <div className="order-line" key={`${item.name}-${index}`}>
              <span>{item.quantity} × {item.name}{item.addons.map((addon) => <small key={addon}>+ {addon}</small>)}</span>
              <strong>{formatMoney(item.total_minor)}</strong>
            </div>
          ))}
          <div className="cart-total">
            {order.tax_minor > 0 && <><span>Tax</span><strong>{formatMoney(order.tax_minor)}</strong></>}
            <span className="grand-total">Total</span><strong className="grand-total">{formatMoney(order.total_minor)}</strong>
          </div>
        </article>

        <article className="panel glass-panel">
          <div className="panel-heading"><h2>Payment</h2><span className="status-chip">{paidMinor > 0 && dueMinor > 0 ? 'Part paid' : paymentLabel(order)}</span></div>
          {order.payments.map((payment) => (
            <div className="order-line" key={payment.id}>
              <span>{tenderLabels[payment.tender_type]}<small>{payment.state === 'REFUNDED' ? `Undone · ${payment.undo_reason}` : formatTime(payment.created_at, order.cafe.timezone)}</small></span>
              <strong className={payment.state === 'REFUNDED' ? 'undone' : undefined}>{formatMoney(payment.amount_minor)}</strong>
              {payment.state === 'SETTLED' && permissions.includes('payments.tender.undo') && <button className="quiet-button" type="button" disabled={busy} onClick={() => setAsking(payment.id)} aria-label={`Undo ${tenderLabels[payment.tender_type]} ${formatMoney(payment.amount_minor)}`}>Undo</button>}
              {asking === payment.id && (
                <ReasonForm
                  title={`Undo ${tenderLabels[payment.tender_type]} ${formatMoney(payment.amount_minor)}?`}
                  note="Use this when the wrong payment was recorded. The order goes back to unpaid."
                  required confirmLabel="Undo payment" keepLabel="Keep payment" busy={busy}
                  onConfirm={(reason) => void send(`/tenders/${payment.id}/undo`, { reason }, () => 'Payment undone.')}
                  onClose={() => setAsking('')}
                />
              )}
            </div>
          ))}
          <div className="cart-total">
            <span>Paid</span><strong>{formatMoney(paidMinor)}</strong>
            <span className="grand-total">Still to pay</span><strong className="grand-total">{formatMoney(dueMinor)}</strong>
          </div>
          {dueMinor > 0 && (
            <>
              <label className="field-label">Amount in ₹
                <input inputMode="decimal" autoComplete="off" value={typed} onChange={(event) => setAmount(event.target.value)} disabled={busy} />
              </label>
              <div className="button-row">
                <button className="primary-button" type="button" disabled={busy} onClick={() => takePayment('CASH')}>Cash received</button>
                <button className="primary-button" type="button" disabled={busy} onClick={() => takePayment('UPI')}>UPI received</button>
              </div>
              <p className="muted small-print">For part cash and part UPI, change the amount and record each part. UPI — recorded by staff, NOT verified by a gateway. Check the café's phone first.</p>
            </>
          )}
        </article>
      </div>

      <article className="panel glass-panel order-actions">
        <div role="status">{message && <p className="notice glass-panel">{message}</p>}</div>
        <div className="button-row">
          <button className="quiet-button" type="button" disabled={busy} onClick={() => void printBill()}>Print bill</button>
          {!cancelled && (isEarly || permissions.includes('orders.cancel.any')) && <button className="quiet-button danger-text" type="button" disabled={busy} onClick={() => setAsking('cancel')}>Cancel order</button>}
        </div>
        {!cancelled && !isEarly && !permissions.includes('orders.cancel.any') && <p className="muted small-print">Only a manager or owner can cancel this order now.</p>}
        {asking === 'cancel' && !cancelled && (
          <ReasonForm
            title={`Cancel order ${order.order_number}?`}
            note="The kitchen will see it as cancelled. A cancelled order cannot be brought back."
            returned={paidMinor > 0 ? `I have given back ${formatMoney(paidMinor)}` : undefined}
            required={!isEarly} confirmLabel={`Cancel order ${order.order_number}`} keepLabel="Keep order" busy={busy}
            onConfirm={(reason) => void send('/cancel', { reason, returnedMinor: paidMinor }, () => `Order ${order.order_number} is cancelled.${order.table_label ? ` ${order.table_label} stays busy until you clear it in Tables.` : ''}`)}
            onClose={() => setAsking('')}
          />
        )}
      </article>
      <Bill order={order} paidMinor={paidMinor} />
    </section>
  )
}

// Hidden on screen. When printing, it is the only thing shown.
function Bill({ order, paidMinor }: { order: OrderDetail; paidMinor: number }) {
  const { cafe } = order
  return (
    <article className="bill">
      <header>
        <strong>{cafe.name}</strong>
        <p>{cafe.address ?? cafe.outlet}</p>
        {cafe.phone && <p>Phone: {cafe.phone}</p>}
        {cafe.fssai && <p>FSSAI: {cafe.fssai}</p>}
      </header>
      <p className="bill-line"><strong>Bill {order.order_number}</strong><strong>{placeLabel(order)}</strong></p>
      <p>{formatTime(order.created_at, cafe.timezone)}</p>
      {order.order_status === 'CANCELLED' && <p className="bill-cancelled">CANCELLED</p>}
      <div className="bill-items">
        {order.items.map((item, index) => (
          <p className="bill-line" key={`${item.name}-${index}`}>
            <span>{item.quantity} × {item.name}{item.addons.map((addon) => <small key={addon}>+ {addon}</small>)}</span>
            <span>{formatMoney(item.total_minor)}</span>
          </p>
        ))}
      </div>
      {order.tax_minor > 0 && <p className="bill-line"><span>Tax</span><span>{formatMoney(order.tax_minor)}</span></p>}
      <p className="bill-line bill-total"><strong>Total</strong><strong>{formatMoney(order.total_minor)}</strong></p>
      {order.payments.filter((payment) => payment.state === 'SETTLED').map((payment) => (
        <p className="bill-line" key={payment.id}><span>Paid by {tenderLabels[payment.tender_type]}</span><span>{formatMoney(payment.amount_minor)}</span></p>
      ))}
      {order.order_status !== 'CANCELLED' && paidMinor < order.total_minor && <p className="bill-line"><strong>{paidMinor > 0 ? 'Still to pay' : 'Unpaid'}</strong><strong>{formatMoney(order.total_minor - paidMinor)}</strong></p>}
      <footer>Thank you. Please visit again.</footer>
    </article>
  )
}

function ReportsPage({ user }: { user: User }) {
  // Empty means today. The café's today comes from the server, because a new day starts at 4 AM.
  const [day, setDay] = useState('')
  // While a year is being typed the browser reports years such as 0002.
  const { answer, reload } = useApi<{ summary: DaySummary }>((day === '' || day >= '2000') && `/api/reports/summary${day && `?day=${day}`}`, user)
  const summary = answer?.data?.summary
  const { rows, total } = moneyRows(summary?.money ?? [])
  return (
    <section>
      <PageHeader eyebrow="DAILY SUMMARY" title="Reports" action={
        <div className="report-day">
          <label className="field-label">Day
            <input type="date" value={day || summary?.day || ''} max={summary?.today} onChange={(event) => setDay(event.target.value)} />
          </label>
          <button className="quiet-button" type="button" onClick={reload}>Refresh</button>
        </div>
      } />
      {answer && !summary
        ? <p className="notice glass-panel" role="alert">Could not load this day. Check the internet and press Refresh.</p>
        : <p className="kds-count" role="status">{!answer || !summary ? 'Loading…' : summary.day === summary.today ? `${formatDay(summary.day)}, so far. Loaded at ${new Date(answer.at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}.` : `${formatDay(summary.day)}, full day.`}</p>}
      {summary && (
        <>
          <div className="metric-grid">
            <MetricCard label="Orders" value={String(summary.orders.count)} detail="Without cancelled orders" tone="cyan" />
            <MetricCard label="Order value" value={formatMoney(summary.orders.value_minor)} detail="Paid and unpaid together" />
            <MetricCard label="Still unpaid" value={formatMoney(summary.orders.unpaid_minor)} detail="From this day's orders" tone="amber" />
            <MetricCard label="Cancelled" value={String(summary.orders.cancelled)} detail="From this day's orders" />
          </div>
          <article className="panel glass-panel report-panel">
            <h2>Money</h2>
            <table className="money-table">
              <thead><tr><th scope="col">Paid by</th><th scope="col">Taken</th><th scope="col">Undone or returned</th><th scope="col">Kept</th></tr></thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.tender_type}>
                    <th scope="row">{tenderLabels[row.tender_type]}{row.tender_type === 'UPI' && <small>Recorded by staff, not checked</small>}</th>
                    <td>{formatMoney(row.taken_minor)}</td><td>{formatMoney(row.undone_minor)}</td><td>{formatMoney(row.kept_minor)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot><tr><th scope="row">Total</th><td>{formatMoney(total.taken_minor)}</td><td>{formatMoney(total.undone_minor)}</td><td>{formatMoney(total.kept_minor)}</td></tr></tfoot>
            </table>
            <p className="muted">Cash kept is {formatMoney(rows[0].kept_minor)}. Add the change you started the day with. That is what should be in the drawer.</p>
          </article>
          <article className="panel glass-panel">
            <h2>Things to check</h2>
            <div className="compact-list">
              {summary.to_check.map((line, index) => (
                <div className="compact-row" key={index}>
                  <div>
                    <Link className="row-link" to={`/orders/${line.order_id}`}>{line.order_number} · {formatDay(line.business_day)}</Link>
                    <span>{line.kind === 'UNPAID' ? 'Still to pay' : line.kind === 'UNDONE' ? `${tenderLabels[line.tender_type ?? ''] ?? 'A'} payment undone` : line.returned_minor ? `Order cancelled, ${formatMoney(line.returned_minor)} returned` : 'Order cancelled'}{line.reason && `: ${line.reason}`}</span>
                    {line.at && <span>{formatTime(line.at, summary.timezone)}{line.done_by && ` · ${line.done_by}`}</span>}
                  </div>
                  <strong>{formatMoney(line.amount_minor)}</strong>
                </div>
              ))}
              {summary.to_check.length === 0 && <p className="empty-state">Nothing to check for this day.</p>}
            </div>
          </article>
        </>
      )}
    </section>
  )
}

function AuditPage({ user }: { user: User }) {
  const [events, setEvents] = useState<Array<{ action: string; entity_type: string; entity_id: string; created_at: string }>>([])
  useEffect(() => { void apiFetch<{ events: typeof events }>('/api/audit', user).then((data) => setEvents(data.events)).catch(() => setEvents([])) }, [user])
  return (
    <section>
      <PageHeader eyebrow="SECURITY & HISTORY" title="Audit log" />
      <article className="panel glass-panel table-panel">
        {events.map((event, index) => (
          <div className="audit-row" key={`${event.entity_id}-${index}`}><span className="audit-dot" /><div><strong>{event.action}</strong><span>{event.entity_type}</span></div><time>{new Date(event.created_at).toLocaleString('en-IN')}</time></div>
        ))}
        {events.length === 0 && <p className="empty-state">No audit events.</p>}
      </article>
    </section>
  )
}

function PricingPage() {
  const [paused, setPaused] = useState(false)
  return (
    <section>
      <PageHeader eyebrow="PRICING ENGINE" title="Pricing" action={<button className={paused ? 'primary-button' : 'quiet-button'} onClick={() => setPaused((value) => !value)}>{paused ? 'Resume dynamic pricing' : 'Pause dynamic pricing'}</button>} />
      <div className="metric-grid">
        <MetricCard label="Engine" value={paused ? 'PAUSED' : 'BASE MODE'} detail="Automatic changes disabled until pilot gates" tone={paused ? 'amber' : 'cyan'} />
        <MetricCard label="Envelope" value="+10% / −10%" detail="Configured when demand pricing activates" />
        <MetricCard label="Evaluation" value="15 min" detail="Server scheduling target" />
      </div>
      <article className="panel glass-panel">
        <div className="panel-heading"><div><p className="eyebrow">SAFETY</p><h2>Dynamic pricing is not live</h2></div><span className="status-pill">PILOT HOLD</span></div>
        <p className="muted">This screen records future controls only. Automatic changes remain disabled until floor, tax, baseline, owner approval and test gates are complete.</p>
      </article>
    </section>
  )
}

function PlaceholderPage({ title, eyebrow, description }: { title: string; eyebrow: string; description: string }) {
  return (
    <section>
      <PageHeader eyebrow={eyebrow} title={title} />
      <article className="panel glass-panel placeholder-panel"><span className="placeholder-icon">FX</span><h2>{title}</h2><p className="muted">{description}</p></article>
    </section>
  )
}

function AccessDeniedPage() {
  return (
    <section className="message-card glass-panel" role="alert">
      <p className="eyebrow">STAFF ACCESS</p>
      <h1>Access denied</h1>
      <p className="muted">Your role does not have permission to open this screen.</p>
    </section>
  )
}

function NotFoundPage() {
  return (
    <main className="message-page">
      <section className="message-card glass-panel">
        <p className="eyebrow">NOT FOUND</p>
        <h1>This page is unavailable</h1>
      </section>
    </main>
  )
}

function StaffRoute({ path, profile, children }: { path: string; profile: StaffProfile; children: ReactNode }) {
  return hasStaffRoutePermission(path, profile.permissions) ? <>{children}</> : <AccessDeniedPage />
}

function PublicQRPage() {
  const [categories, setCategories] = useState<MenuCategory[]>([])
  const [cart, setCart] = useState<CartLine[]>([])
  const [quote, setQuote] = useState<{ quoteId: string; totalMinor: number; taxMinor: number; expiresAt: string } | null>(null)
  useEffect(() => {
    void fetch('/api/public/menu').then((response) => response.json()).then((data: { categories: MenuCategory[] }) => setCategories(data.categories)).catch(() => setCategories([]))
  }, [])
  function add(item: MenuItem) {
    setQuote(null)
    setCart((current) => {
      const found = current.find((line) => line.id === item.id)
      return found ? current.map((line) => line.id === item.id ? { ...line, quantity: line.quantity + 1 } : line) : [...current, { ...item, quantity: 1 }]
    })
  }
  async function requestQuote() {
    const response = await fetch('/api/public/quotes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lines: cart.map((line) => ({ itemId: line.id, quantity: line.quantity })) }),
    })
    if (response.ok) setQuote(await response.json())
  }
  return (
    <main className="customer-page">
      <div className="customer-header"><div><p className="eyebrow">TABLE T4 · MAIN CAFE</p><h1>The Food Exchange</h1></div><span className="status-pill">QR DEMO</span></div>
      <section className="customer-menu">
        {categories.map((category) => (
          <div key={category.id}>
            <h2>{category.name}</h2>
            <div className="customer-grid">
              {category.items.filter((item) => item.status === 'AVAILABLE').map((item) => (
                <button className="customer-item glass-panel" key={item.id} onClick={() => add(item)}>
                  <div className="customer-item-icon">FX</div><strong>{item.name}</strong><span>{item.description}</span><b>{formatMoney(item.priceMinor)}</b>
                </button>
              ))}
            </div>
          </div>
        ))}
      </section>
      {cart.length > 0 && (
        <aside className="customer-cart glass-panel">
          <div><p className="eyebrow">YOUR CART</p><strong>{cart.reduce((sum, line) => sum + line.quantity, 0)} items</strong></div>
          <div className="customer-cart-total"><span>{quote ? 'Server quote total' : 'Estimated menu total'}</span><strong>{quote ? formatMoney(quote.totalMinor) : formatMoney(cart.reduce((sum, line) => sum + line.priceMinor * line.quantity, 0))}</strong></div>
          {!quote ? <button className="primary-button liquid-button" onClick={() => void requestQuote()}>Get 5-minute quote</button> : <button className="quiet-button" onClick={() => setQuote(null)}>Request updated quote</button>}
          {quote && <small>Quote expires {new Date(quote.expiresAt).toLocaleTimeString('en-IN')}</small>}
        </aside>
      )}
    </main>
  )
}

function StaffApplication({ user, profile }: { user: User; profile: StaffProfile }) {
  const navigate = useNavigate()
  const membership = profile.memberships[0]
  const navigation = getStaffNavigation(profile.permissions)

  async function handleSignOut() {
    await signOut(auth)
    navigate('/login', { replace: true })
  }

  return (
    <div className="app-shell">
      <aside className="sidebar glass-panel">
        <div className="brand-block">
          <span className="brand-mark liquid-mark">B</span>
          <div><strong>The Food Exchange</strong><span>by Bros</span></div>
        </div>
        <div className="role-block"><span className="eyebrow">SIGNED IN AS</span><strong>{membership.role}</strong></div>
        <nav className="staff-nav" aria-label="Staff navigation">
          {navigation.map((item) => (
            <NavLink key={item.path} to={item.path} end={item.path === '/'} className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-footer">
          <span className="connection-indicator">Local demo environment</span>
          <span className="user-email">{profile.user.email}</span>
          <button className="quiet-button signout-button" type="button" onClick={() => void handleSignOut()}>Sign out</button>
        </div>
      </aside>
      <main className="workspace">
        <Routes>
          <Route path="/" element={<StaffRoute path="/" profile={profile}><OverviewPage user={user} permissions={profile.permissions} /></StaffRoute>} />
          <Route path="/pos" element={<StaffRoute path="/pos" profile={profile}><POSPage user={user} /></StaffRoute>} />
          <Route path="/orders" element={<StaffRoute path="/orders" profile={profile}><OrdersPage user={user} /></StaffRoute>} />
          <Route path="/orders/:orderId" element={<StaffRoute path="/orders" profile={profile}><OrderRoute user={user} permissions={profile.permissions} /></StaffRoute>} />
          <Route path="/kds" element={<StaffRoute path="/kds" profile={profile}><KitchenPage user={user} canStep={profile.permissions.includes('kds.transition')} /></StaffRoute>} />
          <Route path="/menu" element={<StaffRoute path="/menu" profile={profile}><MenuPage user={user} canEdit={profile.permissions.includes('menu.write')} /></StaffRoute>} />
          <Route path="/pricing" element={<StaffRoute path="/pricing" profile={profile}><PricingPage /></StaffRoute>} />
          <Route path="/tables" element={<StaffRoute path="/tables" profile={profile}><TablesPage user={user} /></StaffRoute>} />
          <Route path="/payments" element={<StaffRoute path="/payments" profile={profile}><PaymentsPage user={user} /></StaffRoute>} />
          <Route path="/reports" element={<StaffRoute path="/reports" profile={profile}><ReportsPage user={user} /></StaffRoute>} />
          <Route path="/audit" element={<StaffRoute path="/audit" profile={profile}><AuditPage user={user} /></StaffRoute>} />
          <Route path="/staff-access" element={<StaffRoute path="/staff-access" profile={profile}><PlaceholderPage eyebrow="STAFF ACCESS" title="Staff access" description="Manage named staff and role assignments. Server authorization is active; invitation management is a later foundation step." /></StaffRoute>} />
          <Route path="/business-settings" element={<StaffRoute path="/business-settings" profile={profile}><PlaceholderPage eyebrow="BUSINESS SETTINGS" title="Business settings" description="Configure outlet details, tax approval, payment provider, hardware and retention settings in later compliance phases." /></StaffRoute>} />
          <Route path="/business-access" element={<StaffRoute path="/business-access" profile={profile}><PlaceholderPage eyebrow="PLATFORM" title="Business access" description="Platform tenant management is not enabled in the local demo." /></StaffRoute>} />
          <Route path="/outlet-access" element={<StaffRoute path="/outlet-access" profile={profile}><PlaceholderPage eyebrow="OUTLET ACCESS" title="Outlet access" description="Outlet-scoped staff administration is pending." /></StaffRoute>} />
          <Route path="/my-permissions" element={<StaffRoute path="/my-permissions" profile={profile}><PlaceholderPage eyebrow="PERMISSIONS" title="My permissions" description="This account receives permissions from server-side memberships." /></StaffRoute>} />
          <Route path="/station-access" element={<StaffRoute path="/station-access" profile={profile}><PlaceholderPage eyebrow="KITCHEN" title="Station access" description="Kitchen staff can use the KDS when assigned to the main station." /></StaffRoute>} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </main>
    </div>
  )
}

export default function App() {
  const [user, setUser] = useState<User | null>(null)
  const [authReady, setAuthReady] = useState(false)
  const [profile, setProfile] = useState<StaffProfile | null>(null)
  const [profileState, setProfileState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [profileError, setProfileError] = useState('')
  const requestVersion = useRef(0)

  useEffect(() => {
    return onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser)
      setAuthReady(true)
      if (!nextUser) {
        setProfile(null)
        setProfileError('')
        setProfileState('loading')
        return
      }
      setProfileState('loading')
      setProfileError('')
      const version = ++requestVersion.current
      void nextUser.getIdToken().then((token) => fetch('/api/me', { headers: { Authorization: `Bearer ${token}` } }))
        .then(async (response) => {
          if (response.ok) return response.json()
          const data = await response.json() as { error?: { message?: unknown } }
          const message = data.error?.message
          throw new Error(typeof message === 'string' ? message : 'The server could not verify staff access.')
        })
        .then((data: unknown) => {
          if (version === requestVersion.current && isStaffProfile(data)) {
            setProfile(data)
            setProfileState('ready')
          } else if (version === requestVersion.current) {
            setProfile(null)
            setProfileError('The server returned an invalid staff profile.')
            setProfileState('error')
          }
        })
        .catch((error: unknown) => {
          if (version === requestVersion.current) {
            setProfile(null)
            setProfileError(error instanceof Error ? error.message : 'The server could not verify staff access.')
            setProfileState('error')
          }
        })
    })
  }, [])

  async function clearSession() {
    await signOut(auth)
  }

  if (!authReady) return <main className="message-page"><p>Connecting to the local sign-in service…</p></main>

  return (
    <Routes>
      <Route path="/qr/:token" element={publicQrRoutesEnabled ? <PublicQRPage /> : <NotFoundPage />} />
      <Route path="/login" element={profileState === 'ready' ? <Navigate to="/" replace /> : <LoginPage />} />
      <Route
        path="/*"
        element={
          user && profile && profileState === 'ready'
            ? <StaffApplication user={user} profile={profile} />
            : user && profileState === 'loading'
              ? <main className="message-page"><p>Checking your staff access…</p></main>
              : user
                ? <main className="message-page"><section className="message-card glass-panel"><p className="eyebrow">STAFF ACCESS</p><h1>Sign-in session needs attention</h1><p className="muted">{profileError || 'The emulator may have restarted or this account may not have a staff membership.'}</p><button className="primary-button" type="button" onClick={() => void clearSession()}>Sign out and try again</button></section></main>
                : <Navigate to="/login" replace />
        }
      />
    </Routes>
  )
}
