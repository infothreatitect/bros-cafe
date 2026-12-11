# 16 — Development Backlog and Acceptance Stories

Priorities: **P0** required for safe MVP, **P1** required for the integrated pilot, **P2** post-pilot/scale.

## Epic A — Foundation, tenancy and auth (P0)

- **A1 Tenant/outlet model**: create business and outlet records, timezone/currency and membership linkage. Acceptance: every business-owned API access is outlet/tenant-scoped and cross-tenant tests fail safely.
- **A2 Authentication and RBAC**: define owner/manager/cashier/kitchen roles and granular permissions. Acceptance: API tests verify positive and negative permissions.
- **A3 Audit foundation**: append-only audit event service and request IDs. Acceptance: sensitive actions produce actor/time/reason records without secrets/PII spill.
- **A4 Environment/secrets**: separate dev/staging/prod config and secret storage. Acceptance: no private credentials in frontend bundles or repository.

## Epic B — Menu, tax and price snapshots (P0)

- **B1 Menu categories/items/modifiers**: CRUD and availability state.
- **B2 Item price/cost/floor**: store base price in paise, optional cost and approved floor. Acceptance: auto pricing cannot be enabled until floor and required config exist.
- **B3 Tax configuration**: versioned outlet/item tax profiles approved by accountant. Acceptance: bill math deterministic and historic tax snapshots remain unchanged after config edits.
- **B4 Price quote API**: authoritative quote lines, expiry, price version and totals. Acceptance: client cannot supply authoritative prices and expired quote returns explicit refresh requirement.
- **B5 Immutable order snapshots**: persist unit price, modifier, discount, tax and total values at confirmation.

## Epic C — Orders and POS (P0)

- **C1 Canonical order lifecycle**: order state separate from payment state.
- **C2 Counter/takeaway POS**: create order, quote, pay/record tender and receipt.
- **C3 Discounts/void/cancel controls**: permissioned operations with reason and audit.
- **C4 Order idempotency**: repeated submission returns the same order or a conflict, never a duplicate.

## Epic D — QR ordering and tables (P1)

- **D1 Tables and QR token lifecycle**: create, rotate and revoke tokens.
- **D2 Customer menu**: mobile-first menu, availability and price explanation.
- **D3 QR cart/quote/confirm**: expiry and reconfirmation behavior.
- **D4 Guest order tracking**: scoped status access with no ability to enumerate other orders.

## Epic E — KDS and realtime (P1)

- **E1 Stations and routing rules**: items/modifiers route to right station.
- **E2 KDS tickets and transitions**: status workflow with actor/time.
- **E3 Realtime events + resync**: reconnect retrieves canonical state; duplicate events are safe.
- **E4 Exception dashboard**: stuck ticket and routing errors visible to manager.

## Epic F — Pricing engine (P0 before any dynamic price goes live)

- **F1 Demand event aggregation**: count eligible sales by item/outlet/time window.
- **F2 Comparable-window baseline**: reliable history, quality flag and fallback to manual mode.
- **F3 Rule config/versioning**: 15-minute interval, 150%/50% thresholds, 5% step, ±10% cap and floor.
- **F4 Tier state machine**: no compounding, one step/window, normal decay and idempotent worker.
- **F5 Veto/safety logic**: pause, override, unknown data, sold-out and margin floor.
- **F6 Price events/audit**: price chart and exact reason for each movement.
- **F7 Manager pause switch**: global/outlet/category/item as allowed; pause effect tested.
- **F8 Quote lock and expiry**: proposed 5-minute lock, explicit reconfirmation on price change.
- **F9 Demand test simulator**: deterministic fixtures and boundary cases; never let a browser timer change authoritative price.

## Epic G — Manual controls (P1)

- **G1 Manual percent override**: scope, reason, start/end and bounds check.
- **G2 Fixed-price override**: allowed bounds and floor validation.
- **G3 Scheduled happy hour/rush mode**: future starts/expiry; overlapping scopes rejected or deterministic.
- **G4 Override audit and cancellation**: actor, reason, time and effective price before/after.

## Epic H — Payments and billing (P1, gateway required for pilot)

- **H1 Counter tender recording**: cash/external tender and operator attribution.
- **H2 Provider adapter**: server-side order/payment creation.
- **H3 Webhook verification**: signature, unique event ID, safe retries and out-of-order handling.
- **H4 Refund workflow**: role check, provider operation, idempotency and audit.
- **H5 Reconciliation report**: missing/duplicate/mismatched payment cases.
- **H6 Receipt/invoice numbering**: CA-approved scheme, including offline behavior.

## Epic I — Offline POS and sync (P1 with explicit limits)

- **I1 PWA shell/menu cache**: only needed data cached; clear offline indicator.
- **I2 Local queue**: UUID/client operation IDs and last-synced price snapshot.
- **I3 Safe sync endpoint**: replay dedupe, version checks and per-record outcome.
- **I4 Conflict UI**: staff can resolve errors; no silent discard.
- **I5 Offline tender policy**: no gateway capture claim without provider confirmation.
- **I6 Offline receipt path**: implement only after CA-approved numbering decision.
- **I7 Scope test**: document QR/gateway and multi-device KDS limitations while offline.

## Epic J — CRM and loyalty (P1 basic)

- **J1 Optional customer enrollment**: guest checkout remains available.
- **J2 Purpose-specific consent**: loyalty vs. marketing separate.
- **J3 Loyalty ledger**: earning/redemption/expiry and atomic balance validation.
- **J4 Customer self-service/support workflow**: correct/withdraw/delete according to policy.

## Epic K — Reporting and pilot (P1)

- **K1 Daily operations report**: sales, refunds, taxes, tenders and exception counts.
- **K2 Pricing report**: demand windows, price movements, vetoes, time at each tier.
- **K3 Contribution metrics**: only where cost coverage is stated.
- **K4 Experiment comparison**: test vs control and baseline; report uncertainty and confounders.

## Epic L — Production readiness (P0/P1)

- **L1 Error monitoring/logging** without secrets/PII.
- **L2 Backup and restore test**.
- **L3 Payment sandbox and failure-path tests**.
- **L4 Cross-tenant/authorization tests**.
- **L5 Accessibility/responsive tests**.
- **L6 Incident runbooks** for wrong price, payment mismatch, outage, KDS failures and data breach.

## Definition of done for every story

- Server-side validation and permission check added.
- Tests cover success, invalid state, retries and relevant security boundary.
- Audit event added for sensitive action.
- Loading/error/empty/offline UI behavior designed where relevant.
- Documentation/decision register updated.
- No secrets or real customer data in fixtures/logs.
