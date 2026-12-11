# 07 — Reference System Architecture

## 1. Architecture principles

- Server is authoritative for price, tax, order total, payment state, permissions and tenant ownership.
- Multi-tenant data model from first migration, even during single-café pilot.
- Modular monolith is preferable for MVP over premature microservices: separate domain modules inside one deployable backend, with background worker(s) for scheduled pricing and reconciliation.
- PostgreSQL-class relational database is recommended because orders, price snapshots, payments and audit events need transactions and relational integrity.
- Tailwind CSS is required for styling. A React-based responsive web/PWA is a reasonable reference option; exact framework and hosting remain implementation decisions.
- Use HTTPS/TLS in every hosted environment.
- Real-time events notify clients, but reconnect always fetches authoritative state from the server.

## 2. Logical components

1. **Customer web app** — responsive QR menu, cart/quote, order status, optional loyalty.
2. **Staff web app/POS** — menu, counter/takeaway orders, checkout, receipts, manual controls, offline queue.
3. **Manager dashboard** — configuration, demand chart, live price ticker, override timeline, audit log and pilot metrics.
4. **KDS client** — station-specific tickets and transitions.
5. **Application API** — authentication, authorization, tenant scoping, price quote, order creation, payment adapters, reports.
6. **Pricing domain module** — demand windows, baseline, tier state machine, veto logic and price events.
7. **Background worker/scheduler** — every-15-minute evaluations, override expiry, quote cleanup, reconciliation jobs.
8. **Database** — relational core, append-only events/audit trail and immutable transaction snapshots.
9. **Realtime delivery** — WebSocket or SSE for price/order/KDS events; source of truth remains database/API.
10. **Payment provider adapter** — provider API, webhook verification, payment-status updates.
11. **Observability** — structured logs, metrics, error reporting, alerting, backups.

## 3. Recommended deployment shape

For MVP use a modular monolith + relational database + background worker. A managed cache/queue is optional; add only when justified. Keep the pricing job and payment webhook handler logically separated from user-facing request handlers even if they live in one repository.

Reference technology choices (recommendations, not locked):
- Frontend: React-based framework with Tailwind CSS; responsive PWA support for POS.
- Server: TypeScript/Node or another server runtime capable of secure transactions and background jobs.
- Database: PostgreSQL.
- Realtime: SSE for simple one-way ticker/status updates or WebSockets if bidirectional interaction is needed.
- Queue/scheduler: reliable server scheduler/background worker with persistent job idempotency; do not rely on a browser timer for pricing.
- Offline POS storage: IndexedDB through a well-maintained abstraction; do not store secrets or payment credentials locally.

## 4. Tenant isolation

- All business-owned records carry `business_id`; outlet-specific records also carry `outlet_id`.
- Authorize every endpoint using membership/role from server-side session/token, not a client-supplied tenant ID.
- Use database constraints and, where supported, row-level security as defense in depth.
- Unique constraints and indexes include tenant/outlet scope where appropriate.
- Background jobs must load tenant scope from trusted database records and cannot process arbitrary IDs supplied by a client.
- Platform operator access is separate from customer-tenant access, time-limited where possible, reason-coded and audited.
- Automated tests must attempt cross-tenant reads, writes, object-ID guessing and export access.

## 5. Transaction boundaries

Place the following in database transactions or equivalent strongly consistent operations:
- Order creation + line snapshots + initial payment attempt reference.
- Commit of a pricing state change + price event + audit event/outbox event.
- Manual override creation/expiry + effective price state refresh.
- Payment webhook event persistence + state transition + order/kitchen eligibility.
- Loyalty earn/redeem ledger + corresponding order reference.

Use an outbox or similarly durable event pattern for important database-to-realtime/job effects. Do not publish an event before its state change is committed.

## 6. Pricing and concurrency

- Use database locking/optimistic version checks when updating an item/outlet price state.
- Unique evaluation key prevents the same 15-minute window being applied twice.
- When manual override activates, price worker and request handler must see one consistent priority policy; use transactions/row version checks to avoid racing update.
- A price update becomes visible only after persisted commit.
- Quotes refer to a price/config version. At checkout, server validates lock/expiry and quote ownership.

## 7. Offline support — explicit limitation

The selected “offline-capable POS” requirement needs a narrowly defined contract. A browser PWA may cache its shell and queue POS writes locally, but it cannot guarantee real-time cross-device KDS while the public internet/server is down.

### MVP offline-lite recommendation

- POS on one registered device can queue eligible orders locally using last-synced menu metadata, fixed/base menu prices (not dynamic tier prices), tax snapshot and unique client operation IDs.
- Price engine pauses. No new authoritative quote is issued offline.
- QR ordering is disabled if the API is unavailable.
- Integrated gateway checkout is unavailable offline.
- Offline receipts follow a CA-approved provisional/sequential-number policy.
- On reconnect, queued commands are idempotently synchronized. Preserve the confirmed offline sale amount; never silently reprice it to the latest online value. Show menu/base-price/tax version conflicts to staff for manager/accountant-reviewed reconciliation.
- KDS may show cached tickets but does not promise live cross-device updates during the outage.

### Full offline alternative

If live POS-to-KDS routing during outages is a non-negotiable pilot requirement, add a local LAN gateway/server or another architecture that provides an authoritative local order journal and device sync. This raises installation, security, backup, update and support complexity. Decide before selecting libraries or hosting.

## 8. Performance and reliability targets (proposed initial targets)

Targets must be measured in pilot, but use them as design goals:
- Normal server API requests: p95 under 500 ms excluding gateway/network latency.
- Price/order/KDS event visible to connected client: p95 under 2 seconds.
- Pricing evaluation: completes within one minute for the pilot menu; no duplicate movements.
- Core POS and QR customer pages: usable on current Android/iOS mobile browsers and typical café Wi-Fi.
- Recovery: database restore process tested, not merely configured.
- Availability: define formal SaaS SLA after pilot; do not claim production availability before measurements.

## 9. Architecture decisions to finalise

- Framework/runtime, database host, authentication method and deployment platform.
- Offline-lite versus local LAN server.
- Payment provider.
- Realtime method.
- Receipt printer/driver strategy.
- File storage for menu photos and retention policy.
- Operational monitoring/error-reporting vendors.


## 10. Owner-confirmed architecture changes from Q22–Q25 and Q30

- Offline target is **offline-lite**: a single registered POS device can queue POS/takeaway sales using a fixed/base menu price and last-synced tax configuration; no automatic pricing, QR checkout or gateway initiation while offline. Multi-device LAN POS/KDS is not guaranteed.
- Offline queued sales must preserve the locally confirmed sale snapshot and be idempotently reconciled. Price conflicts are review items, not permission to alter the sold price silently.
- Each offline-enabled device must be registered. Store minimal local operational data with platform-appropriate protection; show queue age/count and provide a device loss/recovery procedure. Maximum age/capacity are configuration items still to set.
- The owner prefers broad compatibility with modern browsers and printers without requiring certified models in advance. This is a compatibility goal, not a guarantee: standard browser printing and direct ESC/POS/cash-drawer control differ. Do not promise direct printer/cash-drawer support on every browser/OS; document a best-effort support matrix and test the actual pilot hardware before go-live.
- Exact framework/runtime/database/hosting/auth/realtime/worker stack remains an owner/developer decision. Whatever stack is chosen must provide relational transactions, server-side business rules, durable jobs, tenant isolation, signed/session authentication, migrations, observability and tested deployment.
