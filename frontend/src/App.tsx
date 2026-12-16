import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from 'firebase/auth'
import { NavLink, Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import { auth } from './lib/firebase'
import { getStaffNavigation, isStaffProfile, type StaffProfile } from './lib/staff'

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
  payment_status: string
  kitchen_status: string
  total_minor: number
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

function OverviewPage({ user }: { user: User }) {
  const [summary, setSummary] = useState<{ order_count: number; settled_minor: number; active_kitchen: number; unpaid_count: number } | null>(null)
  const [orders, setOrders] = useState<OrderRow[]>([])
  const [menu, setMenu] = useState<MenuCategory[]>([])

  useEffect(() => {
    void Promise.all([
      apiFetch<{ summary: { order_count: number; settled_minor: number; active_kitchen: number; unpaid_count: number } }>('/api/reports/summary', user),
      apiFetch<{ orders: OrderRow[] }>('/api/orders', user),
      apiFetch<{ categories: MenuCategory[] }>('/api/menu', user),
    ]).then(([report, orderData, menuData]) => {
      setSummary(report.summary)
      setOrders(orderData.orders)
      setMenu(menuData.categories)
    }).catch(() => undefined)
  }, [user])

  const featured = menu.flatMap((category) => category.items).filter((item) => item.featured).slice(0, 4)

  return (
    <section>
      <PageHeader eyebrow="LIVE MARKET · MAIN CAFE" title="Overview" action={<button className="quiet-button"><span className="live-dot" /> Live</button>} />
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
                <div className="align-right"><strong>{formatMoney(order.total_minor)}</strong><span className={`status-text ${order.payment_status.toLowerCase()}`}>{order.payment_status}</span></div>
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
  const [cart, setCart] = useState<CartLine[]>([])
  const [quote, setQuote] = useState<{ quoteId: string; subtotalMinor: number; taxMinor: number; totalMinor: number } | null>(null)
  const [channel, setChannel] = useState('COUNTER')
  const [message, setMessage] = useState('')

  useEffect(() => {
    void apiFetch<{ categories: MenuCategory[] }>('/api/menu', user)
      .then((data) => setCategories(data.categories))
      .catch(() => setMessage('Could not load the menu.'))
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
    if (cart.length === 0) return
    setMessage('')
    try {
      const result = await apiFetch<{ quoteId: string; subtotalMinor: number; taxMinor: number; totalMinor: number }>('/api/quotes', user, {
        method: 'POST',
        body: JSON.stringify({ lines: cart.map((item) => ({ itemId: item.id, quantity: item.quantity })) }),
      })
      setQuote(result)
    } catch {
      setMessage('Could not create a server quote.')
    }
  }

  async function createOrder() {
    if (!quote) return
    setMessage('')
    try {
      const result = await apiFetch<{ id: string; orderNumber: string }>('/api/orders', user, {
        method: 'POST',
        body: JSON.stringify({
          quoteId: quote.quoteId,
          channel,
          idempotencyKey: crypto.randomUUID(),
        }),
      })
      setMessage(`Order ${result.orderNumber} created and sent to KDS.`)
      setCart([])
      setQuote(null)
    } catch {
      setMessage('Could not create the order.')
    }
  }

  return (
    <section>
      <PageHeader eyebrow="POINT OF SALE" title="Create order" />
      {message && <p className="notice glass-panel" role="status">{message}</p>}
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
                  <button type="button" onClick={() => setCart((current) => current.map((line) => line.id === item.id ? { ...line, quantity: Math.max(0, line.quantity - 1) } : line).filter((line) => line.quantity > 0))}>−</button>
                  <span>{item.quantity}</span>
                  <button type="button" onClick={() => setCart((current) => current.map((line) => line.id === item.id ? { ...line, quantity: line.quantity + 1 } : line))}>+</button>
                </div>
              </div>
            ))}
            {cart.length === 0 && <p className="empty-state">Select menu items to begin.</p>}
          </div>
          <label className="field-label">Channel
            <select value={channel} onChange={(event) => setChannel(event.target.value)}>
              <option value="COUNTER">Counter</option>
              <option value="TAKEAWAY">Takeaway</option>
              <option value="DINE_IN_QR">Dine-in QR</option>
            </select>
          </label>
          <div className="cart-total">
            <span>Subtotal</span><strong>{formatMoney(quote?.subtotalMinor ?? cartSubtotal)}</strong>
            <span>Tax</span><strong>{formatMoney(quote?.taxMinor ?? 0)}</strong>
            <span className="grand-total">Total</span><strong className="grand-total">{formatMoney(quote?.totalMinor ?? cartSubtotal)}</strong>
          </div>
          {!quote ? (
            <button className="primary-button liquid-button full-width" type="button" onClick={() => void requestQuote()} disabled={cart.length === 0}>Confirm server quote</button>
          ) : (
            <button className="primary-button liquid-button full-width" type="button" onClick={() => void createOrder()}>Place order</button>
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
              <strong>{order.order_number}</strong><span>{order.channel}</span><span className="status-chip">{order.kitchen_status}</span><span className="status-chip">{order.payment_status}</span><strong>{formatMoney(order.total_minor)}</strong>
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

function TablesPage({ user }: { user: User }) {
  const [tables, setTables] = useState<TableRow[]>([])
  const [message, setMessage] = useState('')
  async function load() {
    await apiFetch<{ tables: TableRow[] }>('/api/tables', user).then((data) => setTables(data.tables)).catch(() => setMessage('Could not load tables'))
  }
  useEffect(() => { void load() }, [user])
  async function updateTable(table: TableRow) {
    const status = table.status === 'AVAILABLE' ? 'OCCUPIED' : 'AVAILABLE'
    await apiFetch(`/api/tables/${table.id}`, user, { method: 'PATCH', body: JSON.stringify({ status }) }).catch(() => setMessage('Could not update table'))
    await load()
  }
  return (
    <section>
      <PageHeader eyebrow="TABLES & QR" title="Dining area" action={<a className="primary-button liquid-button" href="/qr/demo" target="_blank" rel="noreferrer">Open demo QR menu</a>} />
      {message && <p className="notice glass-panel">{message}</p>}
      <div className="table-grid">
        {tables.map((table) => (
          <article className="table-card glass-panel" key={table.id}>
            <div className="table-visual">{table.label}</div>
            <div><p className="eyebrow">{table.status}</p><h2>{table.label}</h2><span>{table.capacity ?? 0} seats</span></div>
            <button className="quiet-button" onClick={() => void updateTable(table)}>{table.status === 'AVAILABLE' ? 'Seat table' : 'Clear table'}</button>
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
        <MetricCard label="Refunded" value={String(orders.filter((order) => order.payment_status === 'REFUND_PENDING' || order.payment_status === 'REFUND_PENDING').length)} detail="Exception queue" />
      </div>
      <article className="panel glass-panel table-panel">
        {orders.map((order) => (
          <div className="payment-row" key={order.id}><div><strong>{order.order_number}</strong><span>{order.channel}</span></div><span className="status-chip">{order.payment_status}</span><strong>{formatMoney(order.total_minor)}</strong></div>
        ))}
        {orders.length === 0 && <p className="empty-state">No payment records.</p>}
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
        <div className="bar-chart">
          {[42, 58, 46, 72, 64, 88, 76].map((height, index) => <div key={index}><span style={{ height: `${height}%` }} /><small>{['Mon','Tue','Wed','Thu','Fri','Sat','Sun'][index]}</small></div>)}
        </div>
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
  const [membershipId, setMembershipId] = useState('')
  const membership = profile.memberships.find((item) => item.id === membershipId) ?? profile.memberships[0]
  const navigation = getStaffNavigation(membership.role)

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
          <select className="membership-select" value={membership.id} onChange={(event) => setMembershipId(event.target.value)}>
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
          <Route path="/" element={<OverviewPage user={user} />} />
          <Route path="/pos" element={<POSPage user={user} />} />
          <Route path="/orders" element={<OrdersPage user={user} />} />
          <Route path="/kds" element={<KDSPage user={user} />} />
          <Route path="/menu" element={<MenuPage user={user} />} />
          <Route path="/pricing" element={<PricingPage />} />
          <Route path="/tables" element={<TablesPage user={user} />} />
          <Route path="/payments" element={<OrdersAndPaymentsPage user={user} payments />} />
          <Route path="/reports" element={<ReportsPage user={user} />} />
          <Route path="/audit" element={<AuditPage user={user} />} />
          <Route path="/staff-access" element={<PlaceholderPage eyebrow="STAFF ACCESS" title="Staff access" description="Manage named staff and role assignments. Server authorization is active; invitation management is a later foundation step." />} />
          <Route path="/business-settings" element={<PlaceholderPage eyebrow="BUSINESS SETTINGS" title="Business settings" description="Configure outlet details, tax approval, payment provider, hardware and retention settings in later compliance phases." />} />
          <Route path="/business-access" element={<PlaceholderPage eyebrow="PLATFORM" title="Business access" description="Platform tenant management is not enabled in the local demo." />} />
          <Route path="/outlet-access" element={<PlaceholderPage eyebrow="OUTLET ACCESS" title="Outlet access" description="Outlet-scoped staff administration is pending." />} />
          <Route path="/my-permissions" element={<PlaceholderPage eyebrow="PERMISSIONS" title="My permissions" description="This account receives permissions from server-side memberships." />} />
          <Route path="/station-access" element={<PlaceholderPage eyebrow="KITCHEN" title="Station access" description="Kitchen staff can use the KDS when assigned to the main station." />} />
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
