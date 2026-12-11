# 02 — Product Requirements Document (PRD)

## 1. Product summary

A browser-first café management suite for India, piloted in one independent café and architected for future multi-tenant SaaS. It combines POS/billing, KDS/order routing, table-specific QR ordering, bounded demand-based pricing, manual price controls, basic CRM and loyalty, and reporting.

## 2. Goals

- Process café orders from counter, takeaway and table QR using one order model.
- Calculate and validate prices server-side.
- Apply automatic pricing only within owner-configured limits and when data quality is sufficient.
- Let authorised managers schedule promotions and apply time-limited manual overrides.
- Route accepted orders to the correct kitchen station in near real time.
- Keep payment status, order status, tax calculation, customer-visible totals and receipts consistent.
- Support a defined limited offline POS workflow without silently pretending online features still work.
- Protect each business's data from every other business in the future SaaS model.
- Deliver a mobile-first customer menu and a data-rich futuristic staff dashboard.

## 3. Non-goals for MVP

- AI/ML forecasting or external demand data such as weather.
- Ingredient-level recipe inventory and automated purchasing.
- Third-party delivery aggregator integrations.
- Native iOS/Android apps; use a responsive web/PWA approach unless hardware validation proves otherwise.
- Full accounting/general ledger.
- Advanced email/SMS marketing automation.
- Dynamic bidding, customer-specific prices, personalised price discrimination, or hidden price variation.
- Fully offline multi-device KDS and gateway checkout; these require a separate local infrastructure design.
- Multi-country tax calculation at launch.

## 4. User types

- Platform operator: SaaS support/operations; access tightly controlled and audited.
- Business owner: configures café/outlets, menu, price rules, staff, taxes, payments and reports.
- Outlet manager: manages daily operations, overrides, availability, refunds within permission limits.
- Cashier: creates orders, records permitted tenders, prints/shares receipts, handles assigned voids.
- Kitchen staff: views and updates kitchen tickets only.
- Customer guest: browses a table menu and places an order without an account.
- Loyalty customer: optionally joins loyalty with phone verification and appropriate privacy notices.

## 5. Functional requirements

Requirement IDs are stable references for implementation and tests.

### Business and tenant setup

- `TEN-001` Every business and outlet has a unique ID, status, timezone, currency, tax configuration and settings.
- `TEN-002` All tenant-scoped records are bound to an authenticated business/outlet context on the server; never trust tenant IDs supplied by a browser without authorization.
- `TEN-003` Owners can create categories, menu items, modifiers, item availability, base price and configurable pricing rules.
- `TEN-004` Multi-outlet support is modelled, though first pilot may use one outlet.

### Menu and pricing

- `PRC-001` Base prices are stored in integer minor units (paise), never floating-point money.
- `PRC-002` Each item has a base price, optional price floor, pricing-enabled flag, maximum automatic increase/decrease, step size and applicable tax settings.
- `PRC-003` Price calculations occur on the server and are deterministic for a given persisted rule and demand state.
- `PRC-004` The customer-facing menu shows the current price and clear indication when pricing can change; no silent price update after final order confirmation.
- `PRC-005` Price quotes expire; an expired quote requires a fresh server quote and explicit customer confirmation if the total changes.
- `PRC-006` Every committed price change has an audit event with reason, actor/system source, previous/new amount and rule version.
- `PRC-007` The manager can pause automatic pricing per item, category or outlet.
- `PRC-008` Price floors and automatic deviation limits cannot be bypassed by routine automatic pricing.

### POS and billing

- `POS-001` Cashiers can create counter and takeaway orders.
- `POS-002` POS validates menu item availability, quantity, modifiers, authoritative prices, taxes, discount permissions and order totals.
- `POS-003` The server creates immutable item-price/tax snapshots at order confirmation.
- `POS-004` Roles govern discounts, voids, refunds and manual override use.
- `POS-005` The system records tender type and payment state separately from the order lifecycle.
- `POS-006` The user can view, print or share a receipt in a supported way selected after hardware discovery.
- `POS-007` Offline POS can queue eligible orders locally, use last-synced approved price snapshots and synchronize safely after reconnect; it must display offline status to staff.

### KDS and routing

- `KDS-001` A confirmed/paid-or-authorised order is routed only under configured acceptance policy.
- `KDS-002` Order items route by configured kitchen station/category.
- `KDS-003` Kitchen staff can mark tickets accepted, preparing, ready and served/handed-off according to configured workflow.
- `KDS-004` Updates are idempotent and timestamped; duplicated events do not create duplicate tickets.
- `KDS-005` Cancellations and item changes after kitchen acceptance follow explicit manager-controlled rules.

### QR ordering

- `QR-001` Each table has a unique, revocable QR token associated with one outlet/table.
- `QR-002` Guests can browse, customise, cart and submit orders without creating an account.
- `QR-003` Price quote and checkout totals are calculated by the server.
- `QR-004` Guests can select pay-at-counter or integrated online payment where configured.
- `QR-005` A confirmed order's line prices are immutable; payment retries do not create duplicate orders.
- `QR-006` A disabled, stale, rotated or invalid table token cannot place an order.

### Payments and billing

- `PAY-001` The platform supports cash / externally processed tender recording and an integrated payment-gateway adapter.
- `PAY-002` Gateway order creation and amount calculation happen on the backend.
- `PAY-003` Payment callbacks/webhooks are authenticated and idempotent; browser success redirect alone never proves payment.
- `PAY-004` Payment status and order status remain separate.
- `PAY-005` Captured amounts reconcile exactly to the order's payable amount; over/underpayments are exceptions requiring explicit workflow.
- `PAY-006` Refunds are separate, recorded operations with permission checks and audit history.
- `PAY-007` Tax and invoice configuration is per outlet and professionally validated before production.

### CRM and loyalty

- `CRM-001` Guest checkout does not require phone number or account creation.
- `CRM-002` Customer profile is created only when the customer voluntarily identifies or joins loyalty.
- `CRM-003` Marketing opt-in is separate from operational order communication and loyalty enrolment.
- `LOY-001` A configurable simple stamp/points rule is supported; every earning/redemption is a ledger event.
- `LOY-002` The server validates points balance, expiration and redemption; the browser cannot mint or spend arbitrary points.

### Administration and analytics

- `ADM-001` Owner/manager can configure menu, users, outlet settings and price rules within their permissions.
- `ADM-002` Owner/manager can pause automated pricing quickly.
- `ANA-001` Reports distinguish gross sales, discounts, taxes, refunds, net sales, payment tender and contribution metrics where cost data exists.
- `AUD-001` Sensitive actions and pricing changes are append-only audited events.

## 6. Key user journeys

1. Owner creates outlet → tax/payment settings → menu → price rules → kitchen stations → tables/QRs → staff permissions.
2. Customer scans table QR → sees current menu/prices → obtains server quote → confirms payment mode → places order → sees order status.
3. Cashier creates counter order → server quote → customer pays or payment is recorded → order routes to KDS → receipt closes sale.
4. Pricing worker evaluates demand → computes allowed new tier → persists price event → publishes update to menu and staff screens.
5. Manager creates temporary override → server validates role, range, price floor, scope and expiry → override becomes active → event is audited → automatic pricing resumes on expiry.
6. Network fails → POS enters explicit offline mode → eligible local orders are queued using last-synced prices → gateway checkout and dynamic updates pause → queued orders reconcile on reconnect.

## 7. Launch acceptance principles

- No frontend-supplied price or total can override the server's total.
- No cross-tenant data access is possible.
- Every order line stores the actual price and tax used when confirmed.
- Automatic price never exceeds configured limits or violates the configured price floor.
- Payment webhook retries cannot double-charge, double-complete or duplicate a kitchen ticket.
- Offline reconciliation is idempotent and conflicts are surfaced to staff, never silently discarded.
