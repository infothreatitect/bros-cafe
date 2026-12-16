import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from 'firebase/auth'
import { NavLink, Navigate, Route, Routes, useNavigate, useParams } from 'react-router-dom'
import { auth } from './lib/firebase'
import { getStaffNavigation, isStaffProfile, type StaffProfile, type StaffRole } from './lib/staff'

type MenuItem = {
  id: string
  name: string
  description: string
  status: string
  priceMinor: number
  currency: string
  taxRateBasisPoints: number
  featured: boolean
}
type MenuCategory = { id: string; name: string; items: MenuItem[] }
type CartLine = MenuItem & { quantity: number }
type TableRow = { id: string; label: string; capacity: number | null; status: string }
type OrderRow = {
  id: string
  order_number: string
  channel: string
  order_status: string
  payment_status: string | null
  kitchen_status: string
  total_minor: number | null
  amount_due_minor: number | null
  created_at: string
}
type TicketRow = {
  id: string
  status: string
  station_name: string
  created_at: string
  order_number: string
  channel: string
  payment_status: string
  items: Array<{ name: string; quantity: number }>
}

async function apiFetch<T>(path: string, user: User, options?: RequestInit): Promise<T> {
  const token = await user.getIdToken()
  const response = await fetch(path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(sessionStorage.getItem(`staffMembership:${user.uid}`)
        ? { 'X-Staff-Membership': sessionStorage.getItem(`staffMembership:${user.uid}`)! }
        : {}),
      ...options?.headers,
    },
  })
  if (!response.ok) throw new Error(`Request failed (${response.status})`)
  return await response.json() as T
}

function formatMoney(minor: number) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(minor / 100)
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

function MetricCard({ label, value, detail, tone }: { label: string; value: string; detail: string; tone?: 'cyan' | 'violet' | 'amber' }) {
  return (
    <article className={`metric-card glass-panel ${tone ?? ''}`}>
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{detail}</small>
    </article>
  )
}

function OverviewPage({ user, role }: { user: User; role: StaffRole }) {
  const [summary, setSummary] = useState<{ order_count: number; settled_minor: number; active_kitchen: number; unpaid_count: number } | null>(null)
  const [orders, setOrders] = useState<OrderRow[]>([])
  const [menu, setMenu] = useState<MenuCategory[]>([])

  useEffect(() => {
    if (role === 'Kitchen staff') return
    void Promise.all([
      apiFetch<{ orders: OrderRow[] }>('/api/orders', user),
      apiFetch<{ categories: MenuCategory[] }>('/api/menu', user),
    ]).then(([orderData, menuData]) => {
      setOrders(orderData.orders)
      setMenu(menuData.categories)
    }).catch(() => undefined)
    if (role === 'Business owner' || role === 'Outlet manager') {
      void apiFetch<{ summary: NonNullable<typeof summary> }>('/api/reports/summary', user)
        .then((report) => setSummary(report.summary))
        .catch(() => undefined)
    }
  }, [role, user])

  const featured = menu.flatMap((category) => category.items).filter((item) => item.featured).slice(0, 4)
  if (role === 'Kitchen staff') {
    return <section><PageHeader eyebrow="KITCHEN WORKSPACE" title="Kitchen display" action={<a className="primary-button liquid-button" href="/kds">Open kitchen tickets</a>} /><article className="panel glass-panel"><p className="muted">Kitchen staff can view and update tickets assigned to this outlet.</p></article></section>
  }

  return (
    <section>
      <PageHeader eyebrow="LOCAL DEMO · MAIN CAFE" title="Overview" action={<span className="status-pill">Demo data</span>} />
      <div className="metric-grid">
        <MetricCard label="Orders · 24h" value={String(summary?.order_count ?? 0)} detail="All channels" tone="cyan" />
        <MetricCard label="Settled sales" value={formatMoney(summary?.settled_minor ?? 0)} detail="Confirmed tenders" tone="violet" />
        <MetricCard label="Active kitchen" value={String(summary?.active_kitchen ?? 0)} detail="Needs attention" tone="amber" />
        <MetricCard label="Unpaid" value={String(summary?.unpaid_count ?? 0)} detail="Counter orders" />
      </div>
      <div className="dashboard-grid">
        <article className="panel glass-panel wide">
          <div className="panel-heading">
            <div><p className="eyebrow">CURRENT MENU</p><h2>Featured prices</h2></div>
            <span className="status-pill">BASE PRICE</span>
          </div>
          <div className="price-list">
            {featured.map((item) => (
              <div className="price-row" key={item.id}>
                <div><strong>{item.name}</strong><span>{item.status}</span></div>
                <strong>{formatMoney(item.priceMinor)}</strong>
              </div>
            ))}
          </div>
        </article>
        <article className="panel glass-panel">
          <div className="panel-heading"><div><p className="eyebrow">OPERATIONS</p><h2>Recent orders</h2></div></div>
          <div className="compact-list">
            {orders.slice(0, 5).map((order) => (
              <div className="compact-row" key={order.id}>
                <div><strong>{order.order_number}</strong><span>{order.channel}</span></div>
                <div className="align-right"><strong>{order.total_minor === null ? '—' : formatMoney(order.total_minor)}</strong><span className={`status-text ${(order.payment_status ?? 'hidden').toLowerCase()}`}>{order.payment_status ?? 'Payment details restricted'}</span></div>
              </div>
            ))}
            {orders.length === 0 && <p className="empty-state">No orders yet. Create one in POS.</p>}
          </div>
        </article>
      </div>
    </section>
  )
}

function POSPage({ user }: { user: User }) {
  const [categories, setCategories] = useState<MenuCategory[]>([])
  const [tables, setTables] = useState<TableRow[]>([])
  const [cart, setCart] = useState<CartLine[]>([])
  const [quote, setQuote] = useState<{ quoteId: string; subtotalMinor: number; taxMinor: number; totalMinor: number } | null>(null)
  const [channel, setChannel] = useState('COUNTER')
  const [selectedTableId, setSelectedTableId] = useState('')
  const [message, setMessage] = useState('')
  const [creatingOrder, setCreatingOrder] = useState(false)
  const [unpaidOrder, setUnpaidOrder] = useState<{ id: string; orderNumber: string; totalMinor: number } | null>(null)
  const orderIdempotencyKey = useRef<{ quoteId: string; key: string } | null>(null)
  const cashTenderKey = useRef<{ orderId: string; key: string } | null>(null)

  useEffect(() => {
    void apiFetch<{ categories: MenuCategory[] }>('/api/menu', user)
      .then((data) => setCategories(data.categories))
      .catch(() => setMessage('Could not load the menu.'))
    void apiFetch<{ tables: TableRow[] }>('/api/tables', user)
      .then((data) => setTables(data.tables.filter((table) => table.status === 'AVAILABLE')))
      .catch(() => setMessage('Could not load tables.'))
  }, [user])

  const allItems = categories.flatMap((category) => category.items)
  const cartSubtotal = cart.reduce((sum, item) => sum + item.priceMinor * item.quantity, 0)

  function addItem(item: MenuItem) {
    setQuote(null)
    setCart((current) => {
      const found = current.find((line) => line.id === item.id)
      if (found) return current.map((line) => line.id === item.id ? { ...line, quantity: line.quantity + 1 } : line)
      return [...current, { ...item, quantity: 1 }]
    })
  }

  async function requestQuote() {
    if (cart.length === 0 || (channel === 'DINE_IN_QR' && !selectedTableId)) return
    setMessage('')
    try {
      const result = await apiFetch<{ quoteId: string; subtotalMinor: number; taxMinor: number; totalMinor: number }>('/api/quotes', user, {
        method: 'POST',
        body: JSON.stringify({
          lines: cart.map((item) => ({ itemId: item.id, quantity: item.quantity })),
          ...(channel === 'DINE_IN_QR' ? { tableId: selectedTableId } : {}),
        }),
      })
      setQuote(result)
    } catch {
      setMessage('Could not create a server quote.')
    }
  }

  async function createOrder() {
    if (!quote || creatingOrder) return
    setCreatingOrder(true)
    setMessage('')
    const previousKey = orderIdempotencyKey.current
    const idempotencyKey = previousKey?.quoteId === quote.quoteId
      ? previousKey.key
      : crypto.randomUUID()
    orderIdempotencyKey.current = { quoteId: quote.quoteId, key: idempotencyKey }
    try {
      const result = await apiFetch<{ id: string; orderNumber: string }>('/api/orders', user, {
        method: 'POST',
        body: JSON.stringify({
          quoteId: quote.quoteId,
          channel,
          ...(channel === 'DINE_IN_QR' ? { tableId: selectedTableId } : {}),
          idempotencyKey,
        }),
      })
      setMessage(`Order ${result.orderNumber} created and sent to KDS.`)
      setUnpaidOrder({ id: result.id, orderNumber: result.orderNumber, totalMinor: quote.totalMinor })
      setCart([])
      setQuote(null)
      orderIdempotencyKey.current = null
    } catch {
      setMessage('Could not create the order.')
    } finally {
      setCreatingOrder(false)
    }
  }

  async function recordCashTender() {
    if (!unpaidOrder) return
    const previousKey = cashTenderKey.current
    const idempotencyKey = previousKey?.orderId === unpaidOrder.id ? previousKey.key : crypto.randomUUID()
    cashTenderKey.current = { orderId: unpaidOrder.id, key: idempotencyKey }
    try {
      await apiFetch(`/api/orders/${unpaidOrder.id}/tenders`, user, {
        method: 'POST',
        body: JSON.stringify({ tenderType: 'CASH', amountMinor: unpaidOrder.totalMinor, idempotencyKey }),
      })
      setMessage(`Cash recorded for ${unpaidOrder.orderNumber}.`)
      setUnpaidOrder(null)
      cashTenderKey.current = null
    } catch {
      setMessage('Cash was not recorded. You can safely retry.')
    }
  }

  return (
    <section>
      <PageHeader eyebrow="POINT OF SALE" title="Create order" />
      {message && <p className="notice glass-panel" role="status">{message}</p>}
      {unpaidOrder && <article className="notice glass-panel" role="status">
        <strong>{unpaidOrder.orderNumber} is awaiting payment ({formatMoney(unpaidOrder.totalMinor)}).</strong>
        <p>Online card and UPI payments are not enabled. Record this only after receiving cash.</p>
        <button className="primary-button" type="button" onClick={() => void recordCashTender()}>Record cash received</button>
      </article>}
      <p className="muted">Demo tax and totals are not approved for live sales. No online payment is enabled.</p>
      <div className="pos-layout">
        <article className="panel glass-panel menu-browser">
          <div className="panel-heading"><div><p className="eyebrow">MENU</p><h2>Available items</h2></div></div>
          <div className="item-grid">
            {allItems.filter((item) => item.status === 'AVAILABLE').map((item) => (
              <button className="menu-item-card" key={item.id} type="button" onClick={() => addItem(item)}>
                <span className="item-symbol">FX</span>
                <strong>{item.name}</strong>
                <small>{formatMoney(item.priceMinor)}</small>
              </button>
            ))}
          </div>
        </article>
        <aside className="panel glass-panel cart-panel">
          <div className="panel-heading"><div><p className="eyebrow">CURRENT SALE</p><h2>Cart</h2></div><span className="count-badge">{cart.reduce((sum, line) => sum + line.quantity, 0)}</span></div>
          <div className="cart-lines">
            {cart.map((item) => (
              <div className="cart-row" key={item.id}>
                <div><strong>{item.name}</strong><span>{formatMoney(item.priceMinor)}</span></div>
                <div className="quantity-control">
                  <button type="button" onClick={() => {
                    setQuote(null)
                    setCart((current) => current.map((line) => line.id === item.id ? { ...line, quantity: Math.max(0, line.quantity - 1) } : line).filter((line) => line.quantity > 0))
                  }}>−</button>
                  <span>{item.quantity}</span>
                  <button type="button" onClick={() => {
                    setQuote(null)
                    setCart((current) => current.map((line) => line.id === item.id ? { ...line, quantity: line.quantity + 1 } : line))
                  }}>+</button>
                </div>
              </div>
            ))}
            {cart.length === 0 && <p className="empty-state">Select menu items to begin.</p>}
          </div>
          <label className="field-label">Channel
            <select value={channel} onChange={(event) => {
              setQuote(null)
              setChannel(event.target.value)
            }}>
              <option value="COUNTER">Counter</option>
              <option value="TAKEAWAY">Takeaway</option>
              <option value="DINE_IN_QR">Dine-in QR</option>
            </select>
          </label>
          {channel === 'DINE_IN_QR' && (
            <label className="field-label">Table
              <select value={selectedTableId} onChange={(event) => {
                setQuote(null)
                setSelectedTableId(event.target.value)
              }}>
                <option value="">Select a table</option>
                {tables.map((table) => <option key={table.id} value={table.id}>{table.label}</option>)}
              </select>
            </label>
          )}
          <div className="cart-total">
            <span>Subtotal</span><strong>{formatMoney(quote?.subtotalMinor ?? cartSubtotal)}</strong>
            <span>Tax</span><strong>{formatMoney(quote?.taxMinor ?? 0)}</strong>
            <span className="grand-total">Total</span><strong className="grand-total">{formatMoney(quote?.totalMinor ?? cartSubtotal)}</strong>
          </div>
          {!quote ? (
            <button className="primary-button liquid-button full-width" type="button" onClick={() => void requestQuote()} disabled={cart.length === 0 || (channel === 'DINE_IN_QR' && !selectedTableId)}>Confirm server quote</button>
          ) : (
            <button className="primary-button liquid-button full-width" type="button" onClick={() => void createOrder()} disabled={creatingOrder}>{creatingOrder ? 'Placing order…' : 'Place order'}</button>
          )}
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
          <div className="table-head"><span>Order</span><span>Channel</span><span>Kitchen</span><span>Payment</span><span>Total</span></div>
          {filtered.map((order) => (
            <div className="table-row" key={order.id}>
              <strong>{order.order_number}</strong><span>{order.channel}</span><span className="status-chip">{order.kitchen_status}</span><span className="status-chip">{order.payment_status ?? '—'}</span><strong>{order.total_minor === null ? '—' : formatMoney(order.total_minor)}</strong>
            </div>
          ))}
          {filtered.length === 0 && <p className="empty-state">No matching orders.</p>}
        </div>
      </article>
    </section>
  )
}

function KDSPage({ user }: { user: User }) {
  const [tickets, setTickets] = useState<TicketRow[]>([])
  const [message, setMessage] = useState('')
  async function load() {
    try {
      const data = await apiFetch<{ tickets: TicketRow[] }>('/api/kds/tickets', user)
      setTickets(data.tickets)
    } catch {
      setMessage('Could not load kitchen tickets.')
    }
  }
  useEffect(() => { void load() }, [user])
  async function transition(ticketId: string, status: string) {
    await apiFetch(`/api/kds/tickets/${ticketId}/transitions`, user, { method: 'POST', body: JSON.stringify({ status }) }).catch(() => setMessage('Could not update ticket'))
    await load()
  }
  return (
    <section>
      <PageHeader eyebrow="MAIN STATION" title="Kitchen display" action={<button className="quiet-button" onClick={() => void load()}>Refresh</button>} />
      {message && <p className="notice glass-panel">{message}</p>}
      <div className="kds-grid">
        {tickets.map((ticket) => (
          <article className="kds-card glass-panel" key={ticket.id}>
            <div className="kds-card-head"><div><p className="eyebrow">{ticket.channel}</p><h2>{ticket.order_number}</h2></div><span className="status-chip">{ticket.status}</span></div>
            <div className="kds-items">{ticket.items.map((item, index) => <div key={`${item.name}-${index}`}><strong>{item.quantity}×</strong><span>{item.name}</span></div>)}</div>
            <div className="kds-actions">
              {ticket.status === 'NEW' && <button className="primary-button" onClick={() => void transition(ticket.id, 'ACCEPTED')}>Accept</button>}
              {ticket.status === 'ACCEPTED' && <button className="primary-button" onClick={() => void transition(ticket.id, 'PREPARING')}>Start</button>}
              {ticket.status === 'PREPARING' && <button className="primary-button" onClick={() => void transition(ticket.id, 'READY')}>Ready</button>}
              {ticket.status === 'READY' && <button className="quiet-button" onClick={() => void transition(ticket.id, 'SERVED')}>Hand off</button>}
            </div>
          </article>
        ))}
        {tickets.length === 0 && <article className="panel glass-panel"><p className="empty-state">No kitchen tickets. Create an order in POS.</p></article>}
      </div>
    </section>
  )
}

function MenuPage({ user }: { user: User }) {
  const [categories, setCategories] = useState<MenuCategory[]>([])
  const [message, setMessage] = useState('')
  async function load() {
    await apiFetch<{ categories: MenuCategory[] }>('/api/menu', user).then((data) => setCategories(data.categories)).catch(() => setMessage('Could not load menu'))
  }
  useEffect(() => { void load() }, [user])
  async function toggleItem(item: MenuItem) {
    const status = item.status === 'AVAILABLE' ? 'SOLD_OUT' : 'AVAILABLE'
    await apiFetch(`/api/menu/items/${item.id}`, user, { method: 'PATCH', body: JSON.stringify({ status }) }).catch(() => setMessage('Could not update item'))
    await load()
  }
  return (
    <section>
      <PageHeader eyebrow="MENU MANAGEMENT" title="Menu" action={<button className="primary-button liquid-button" onClick={() => void load()}>Refresh</button>} />
      {message && <p className="notice glass-panel">{message}</p>}
      <div className="menu-management">
        {categories.map((category) => (
          <article className="panel glass-panel" key={category.id}>
            <div className="panel-heading"><div><p className="eyebrow">CATEGORY</p><h2>{category.name}</h2></div></div>
            {category.items.map((item) => (
              <div className="menu-manager-row" key={item.id}>
                <div><strong>{item.name}</strong><span>{item.description || 'No description'}</span></div>
                <strong>{formatMoney(item.priceMinor)}</strong>
                <button className={item.status === 'AVAILABLE' ? 'status-button available' : 'status-button blocked'} onClick={() => void toggleItem(item)}>{item.status}</button>
              </div>
            ))}
          </article>
        ))}
      </div>
    </section>
  )
}

function TablesPage({ user, canManageQr }: { user: User; canManageQr: boolean }) {
  const [tables, setTables] = useState<TableRow[]>([])
  const [message, setMessage] = useState('')
  const [qrPaths, setQrPaths] = useState<Record<string, string>>({})
  async function load() {
    await apiFetch<{ tables: TableRow[] }>('/api/tables', user).then((data) => setTables(data.tables)).catch(() => setMessage('Could not load tables'))
  }
  useEffect(() => { void load() }, [user])
  async function updateTable(table: TableRow) {
    const status = table.status === 'AVAILABLE' ? 'OCCUPIED' : 'AVAILABLE'
    await apiFetch(`/api/tables/${table.id}`, user, { method: 'PATCH', body: JSON.stringify({ status }) }).catch(() => setMessage('Could not update table'))
    await load()
  }
  async function issueQr(tableId: string) {
    setMessage('')
    try {
      const result = await apiFetch<{ path: string }>(`/api/tables/${tableId}/qr`, user, { method: 'POST' })
      setQrPaths((current) => ({ ...current, [tableId]: result.path }))
    } catch {
      setMessage('Could not create or rotate this table QR link.')
    }
  }
  return (
    <section>
      <PageHeader eyebrow="TABLES & QR" title="Dining area" />
      {message && <p className="notice glass-panel">{message}</p>}
      <div className="table-grid">
        {tables.map((table) => (
          <article className="table-card glass-panel" key={table.id}>
            <div className="table-visual">{table.label}</div>
            <div><p className="eyebrow">{table.status}</p><h2>{table.label}</h2><span>{table.capacity ?? 0} seats</span></div>
            <button className="quiet-button" onClick={() => void updateTable(table)}>{table.status === 'AVAILABLE' ? 'Seat table' : 'Clear table'}</button>
            {canManageQr && <button className="quiet-button" onClick={() => void issueQr(table.id)}>Create / rotate QR</button>}
            {qrPaths[table.id] && <a className="quiet-button" href={qrPaths[table.id]} target="_blank" rel="noreferrer">Open table menu</a>}
          </article>
        ))}
      </div>
    </section>
  )
}

function OrdersAndPaymentsPage({ user, payments }: { user: User; payments: boolean }) {
  const [orders, setOrders] = useState<OrderRow[]>([])
  useEffect(() => { void apiFetch<{ orders: OrderRow[] }>('/api/orders', user).then((data) => setOrders(data.orders)).catch(() => setOrders([])) }, [user])
  return (
    <section>
      <PageHeader eyebrow={payments ? 'PAYMENTS & RECONCILIATION' : 'ORDER HISTORY'} title={payments ? 'Payments' : 'Order history'} />
      <div className="metric-grid">
        <MetricCard label="Settled" value={String(orders.filter((order) => order.payment_status === 'SETTLED').length)} detail="Completed sales" tone="cyan" />
        <MetricCard label="Unpaid" value={String(orders.filter((order) => order.payment_status === 'UNPAID').length)} detail="Counter follow-up" tone="amber" />
        <MetricCard label="Refunded" value={String(orders.filter((order) => order.payment_status === 'REFUNDED').length)} detail="Recorded refunds" />
      </div>
      <article className="panel glass-panel table-panel">
        {orders.map((order) => (
          <div className="payment-row" key={order.id}><div><strong>{order.order_number}</strong><span>{order.channel}</span></div><span className="status-chip">{order.payment_status ?? '—'}</span><strong>{formatMoney(order.total_minor ?? 0)}</strong></div>
        ))}
        {orders.length === 0 && <p className="empty-state">No payment records.</p>}
      </article>
    </section>
  )
}

function CashierPaymentsPage({ user }: { user: User }) {
  const [orders, setOrders] = useState<OrderRow[]>([])
  const [message, setMessage] = useState('')
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null)
  const tenderKeys = useRef<Record<string, string>>({})
  async function load() {
    try {
      const data = await apiFetch<{ orders: OrderRow[] }>('/api/orders', user)
      setOrders(data.orders.filter((order) => (order.amount_due_minor ?? 0) > 0))
    } catch {
      setMessage('Could not load unpaid orders.')
    }
  }
  useEffect(() => { void load() }, [user])
  async function recordCash(order: OrderRow) {
    if (!order.amount_due_minor || busyOrderId) return
    const idempotencyKey = tenderKeys.current[order.id] ?? crypto.randomUUID()
    tenderKeys.current[order.id] = idempotencyKey
    setBusyOrderId(order.id)
    setMessage('')
    try {
      await apiFetch(`/api/orders/${order.id}/tenders`, user, {
        method: 'POST',
        body: JSON.stringify({ tenderType: 'CASH', amountMinor: order.amount_due_minor, idempotencyKey }),
      })
      delete tenderKeys.current[order.id]
      setMessage(`Cash recorded for ${order.order_number}.`)
      await load()
    } catch {
      setMessage('Cash was not recorded. You can safely retry.')
    } finally {
      setBusyOrderId(null)
    }
  }
  return (
    <section>
      <PageHeader eyebrow="COUNTER COLLECTION" title="Cash payments" />
      {message && <p className="notice glass-panel" role="status">{message}</p>}
      <article className="panel glass-panel table-panel">
        <p className="muted">Only record cash after it has been received. Card and UPI collection are not enabled.</p>
        {orders.map((order) => (
          <div className="payment-row" key={order.id}>
            <div><strong>{order.order_number}</strong><span>{order.channel}</span></div>
            <strong>{formatMoney(order.amount_due_minor ?? 0)} due</strong>
            <button className="primary-button" disabled={busyOrderId !== null} onClick={() => void recordCash(order)}>
              {busyOrderId === order.id ? 'Recording…' : 'Record cash received'}
            </button>
          </div>
        ))}
        {orders.length === 0 && <p className="empty-state">No unpaid orders need cash collection.</p>}
      </article>
    </section>
  )
}

function ReportsPage({ user }: { user: User }) {
  const [summary, setSummary] = useState<{ order_count: number; settled_minor: number; active_kitchen: number; unpaid_count: number } | null>(null)
  useEffect(() => { void apiFetch<{ summary: typeof summary }>('/api/reports/summary', user).then((data) => setSummary(data.summary)).catch(() => undefined) }, [user])
  return (
    <section>
      <PageHeader eyebrow="ANALYTICS" title="Reports" />
      <div className="metric-grid">
        <MetricCard label="Orders" value={String(summary?.order_count ?? 0)} detail="Last 24 hours" tone="cyan" />
        <MetricCard label="Sales" value={formatMoney(summary?.settled_minor ?? 0)} detail="Settled tenders" tone="violet" />
        <MetricCard label="Kitchen load" value={String(summary?.active_kitchen ?? 0)} detail="Active tickets" tone="amber" />
      </div>
      <article className="panel glass-panel">
        <div className="panel-heading"><div><p className="eyebrow">DAILY SIGNAL</p><h2>Operations pulse</h2></div></div>
        <p className="muted">Historical demand data will appear after the pricing and reporting foundations are approved and implemented.</p>
      </article>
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
  return (
    <section>
      <PageHeader eyebrow="PRICING ENGINE" title="Pricing" />
      <div className="metric-grid">
        <MetricCard label="Engine" value="NOT ACTIVE" detail="No price worker or automatic mutations" tone="amber" />
        <MetricCard label="Envelope" value="±10%" detail="Specification target; not configured or active" />
        <MetricCard label="Evaluation" value="15 min" detail="Specification target; no scheduler exists" />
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

function PublicQRPage() {
  const { token } = useParams()
  const [categories, setCategories] = useState<MenuCategory[]>([])
  const [cart, setCart] = useState<CartLine[]>([])
  const [quote, setQuote] = useState<{ quoteId: string; totalMinor: number; taxMinor: number; expiresAt: string } | null>(null)
  const [tableLabel, setTableLabel] = useState('')
  const [message, setMessage] = useState('')
  const [orderNumber, setOrderNumber] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const idempotencyKey = useRef<string | null>(null)
  useEffect(() => {
    if (!token) return
    void fetch(`/api/public/menu?token=${encodeURIComponent(token)}`)
      .then(async (response) => {
        if (!response.ok) throw new Error('QR link is invalid or inactive.')
        return await response.json() as { categories: MenuCategory[]; table: { label: string } }
      })
      .then((data) => {
        setCategories(data.categories)
        setTableLabel(data.table.label)
        setMessage('')
      })
      .catch(() => setMessage('This QR menu is unavailable. Please ask café staff for help.'))
  }, [token])
  function add(item: MenuItem) {
    setQuote(null)
    setCart((current) => {
      const found = current.find((line) => line.id === item.id)
      return found ? current.map((line) => line.id === item.id ? { ...line, quantity: line.quantity + 1 } : line) : [...current, { ...item, quantity: 1 }]
    })
  }
  async function requestQuote() {
    setMessage('')
    try {
      const response = await fetch('/api/public/quotes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, lines: cart.map((line) => ({ itemId: line.id, quantity: line.quantity })) }),
      })
      if (!response.ok) throw new Error('Quote could not be created.')
      setQuote(await response.json())
      idempotencyKey.current = null
    } catch {
      setMessage('Could not get a current price. Please try again.')
    }
  }
  async function placeOrder() {
    if (!quote || !token || submitting) return
    idempotencyKey.current ??= crypto.randomUUID()
    setSubmitting(true)
    setMessage('')
    try {
      const response = await fetch('/api/public/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, quoteId: quote.quoteId, idempotencyKey: idempotencyKey.current }),
      })
      if (!response.ok) {
        if (response.status === 409) setQuote(null)
        throw new Error('Order could not be submitted.')
      }
      const result = await response.json() as { orderNumber: string }
      setOrderNumber(result.orderNumber)
      setCart([])
      setQuote(null)
      idempotencyKey.current = null
    } catch {
      setMessage('Order was not confirmed. You can safely retry this order.')
    } finally {
      setSubmitting(false)
    }
  }
  return (
    <main className="customer-page">
      <div className="customer-header"><div><p className="eyebrow">{tableLabel ? `TABLE ${tableLabel}` : 'TABLE MENU'}</p><h1>The Food Exchange</h1></div><span className="status-pill">LOCAL DEMO</span></div>
      {message && <p className="notice glass-panel" role="status">{message}</p>}
      {orderNumber && <p className="notice glass-panel" role="status">Order {orderNumber} was sent to the kitchen. Please pay at the counter.</p>}
      <p className="muted">Demo tax and totals are not approved for live sales. No online payment is enabled.</p>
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
          {!quote ? <button className="primary-button liquid-button" onClick={() => void requestQuote()}>Get 5-minute quote</button> : <button className="primary-button liquid-button" disabled={submitting} onClick={() => void placeOrder()}>{submitting ? 'Sending order…' : 'Place order · pay at counter'}</button>}
          {quote && <small>Quote expires {new Date(quote.expiresAt).toLocaleTimeString('en-IN')}</small>}
        </aside>
      )}
    </main>
  )
}

function StaffApplication({ user, profile }: { user: User; profile: StaffProfile }) {
  const navigate = useNavigate()
  const [membershipId, setMembershipId] = useState(() => sessionStorage.getItem(`staffMembership:${user.uid}`) ?? profile.memberships[0]?.id ?? '')
  const membership = profile.memberships.find((item) => item.id === membershipId) ?? profile.memberships[0]
  const navigation = getStaffNavigation(membership.role)
  const canAccess = (path: string) => navigation.some((item) => item.path === path)
  useEffect(() => {
    sessionStorage.setItem(`staffMembership:${user.uid}`, membership.id)
  }, [membership.id, user.uid])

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
        {profile.memberships.length > 1 && (
          <select className="membership-select" value={membership.id} onChange={(event) => {
            sessionStorage.setItem(`staffMembership:${user.uid}`, event.target.value)
            setMembershipId(event.target.value)
          }}>
            {profile.memberships.map((item) => <option value={item.id} key={item.id}>{item.role}</option>)}
          </select>
        )}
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
          <Route path="/" element={membership.role === 'Kitchen staff' ? <Navigate to="/kds" replace /> : <OverviewPage user={user} role={membership.role} />} />
          <Route path="/pos" element={canAccess('/pos') ? <POSPage user={user} /> : <Navigate to="/" replace />} />
          <Route path="/orders" element={canAccess('/orders') ? <OrdersPage user={user} /> : <Navigate to="/" replace />} />
          <Route path="/kds" element={canAccess('/kds') ? <KDSPage user={user} /> : <Navigate to="/" replace />} />
          <Route path="/menu" element={canAccess('/menu') ? <MenuPage user={user} /> : <Navigate to="/" replace />} />
          <Route path="/pricing" element={canAccess('/pricing') ? <PricingPage /> : <Navigate to="/" replace />} />
          <Route path="/tables" element={canAccess('/tables') ? <TablesPage user={user} canManageQr={['Business owner', 'Outlet manager'].includes(membership.role)} /> : <Navigate to="/" replace />} />
          <Route path="/payments" element={canAccess('/payments') ? (membership.role === 'Cashier' ? <CashierPaymentsPage user={user} /> : <OrdersAndPaymentsPage user={user} payments />) : <Navigate to="/" replace />} />
          <Route path="/reports" element={canAccess('/reports') ? <ReportsPage user={user} /> : <Navigate to="/" replace />} />
          <Route path="/audit" element={canAccess('/audit') ? <AuditPage user={user} /> : <Navigate to="/" replace />} />
          <Route path="/staff-access" element={canAccess('/staff-access') ? <PlaceholderPage eyebrow="STAFF ACCESS" title="Staff access" description="Manage named staff and role assignments. Server authorization is active; invitation management is a later foundation step." /> : <Navigate to="/" replace />} />
          <Route path="/business-settings" element={canAccess('/business-settings') ? <PlaceholderPage eyebrow="BUSINESS SETTINGS" title="Business settings" description="Configure outlet details, tax approval, payment provider, hardware and retention settings in later compliance phases." /> : <Navigate to="/" replace />} />
          <Route path="/business-access" element={canAccess('/business-access') ? <PlaceholderPage eyebrow="PLATFORM" title="Business access" description="Platform tenant management is not enabled in the local demo." /> : <Navigate to="/" replace />} />
          <Route path="/outlet-access" element={canAccess('/outlet-access') ? <PlaceholderPage eyebrow="OUTLET ACCESS" title="Outlet access" description="Outlet-scoped staff administration is pending." /> : <Navigate to="/" replace />} />
          <Route path="/my-permissions" element={canAccess('/my-permissions') ? <PlaceholderPage eyebrow="PERMISSIONS" title="My permissions" description="This account receives permissions from server-side memberships." /> : <Navigate to="/" replace />} />
          <Route path="/station-access" element={canAccess('/station-access') ? <PlaceholderPage eyebrow="KITCHEN" title="Station access" description="Kitchen staff can use the KDS when assigned to the main station." /> : <Navigate to="/" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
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
  const requestVersion = useRef(0)

  useEffect(() => {
    return onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser)
      setAuthReady(true)
      if (!nextUser) {
        setProfile(null)
        setProfileState('loading')
        return
      }
      setProfileState('loading')
      const version = ++requestVersion.current
      void nextUser.getIdToken().then((token) => fetch('/api/me', { headers: { Authorization: `Bearer ${token}` } }))
        .then((response) => response.ok ? response.json() : Promise.reject())
        .then((data: unknown) => {
          if (version === requestVersion.current && isStaffProfile(data)) {
            setProfile(data)
            setProfileState('ready')
          } else if (version === requestVersion.current) {
            setProfile(null)
            setProfileState('error')
          }
        })
        .catch(() => {
          if (version === requestVersion.current) {
            setProfile(null)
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
      <Route path="/qr/:token" element={<PublicQRPage />} />
      <Route path="/login" element={profileState === 'ready' ? <Navigate to="/" replace /> : <LoginPage />} />
      <Route
        path="/*"
        element={
          user && profile && profileState === 'ready'
            ? <StaffApplication user={user} profile={profile} />
            : user && profileState === 'loading'
              ? <main className="message-page"><p>Checking your staff access…</p></main>
              : user
                ? <main className="message-page"><section className="message-card glass-panel"><p className="eyebrow">STAFF ACCESS</p><h1>Sign-in session needs a refresh</h1><p className="muted">The emulator may have restarted or this account may not have a staff membership.</p><button className="primary-button" type="button" onClick={() => void clearSession()}>Sign out and try again</button></section></main>
                : <Navigate to="/login" replace />
        }
      />
    </Routes>
  )
}
