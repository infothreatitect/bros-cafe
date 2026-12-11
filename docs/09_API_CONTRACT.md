# 09 — API Contract (Logical REST API)

These routes are a starting contract, not provider-specific generated code. Prefix with `/api/v1`. All responses are JSON except redirects/hosted payment provider flows. Use a consistent error envelope and request correlation ID.

## 1. Global API rules

- HTTPS required outside local development.
- Authenticated staff endpoints derive business/outlet memberships server-side.
- Guest endpoints derive outlet/table from validated QR token, not free-form client IDs.
- Validate request schemas on the server. Reject unknown sensitive fields where appropriate.
- Use idempotency keys for order creation, payment initiation, offline sync and financial operations.
- All timestamps ISO 8601 UTC. All monetary values are integer minor units (paise) and have currency.
- Never trust a client-supplied price, tax, discount, role, tenant, outlet or payment-success flag.
- Return `request_id` for support/audit tracing.

## 2. Core endpoints

### Identity and configuration
- `GET /me` — current user and authorised memberships.
- `GET /outlets/{outletId}/settings` — authorised outlet settings; do not expose credentials/secrets.
- `GET /outlets/{outletId}/menu` — current menu, availability, current committed effective prices and customer-visible explanations.
- `POST /admin/menu/items` / `PATCH /admin/menu/items/{itemId}` — owner/manager menu management.
- `POST /admin/price-rules` / `PATCH /admin/price-rules/{ruleId}` — manage bounded pricing config.
- `POST /admin/pricing/pause` — pause/resume by allowed scope; audit action.

### Pricing and quotes
- `POST /public/quotes` — guest/customer price quote. Input: QR token or authorised outlet context, items `{menuItemId, quantity, modifierIds[]}` and optional customer/session ref. Output: `quoteId`, `expiresAt`, lines with server prices/tax details, totals, current pricing metadata. Must throttle and validate QR token.
- `GET /public/quotes/{quoteId}` — read quote within scoped guest capability/session policy.
- `POST /admin/price-overrides` — create override; input includes scope, type, `percentageBps` for a percent delta or `fixedPrice` money object for a fixed price, start/end and mandatory reason. Server validates type-specific fields, permission, price bounds, owner emergency constraints and Q06 priority. Never use an ambiguous generic `value` field.
- `POST /admin/price-overrides/{id}/cancel` — cancel override with reason.
- `GET /admin/pricing/events` — authorised price history and explanations.

### Orders / POS / QR
- `POST /orders` — create order from valid quote or authorised POS request; requires idempotency key. Server recalculates/validates totals before commit.
- `GET /orders/{orderId}` — scoped order summary/status.
- `POST /orders/{orderId}/cancel` — permission/policy checked.
- `POST /orders/{orderId}/discounts` — only if implemented; applies permission and policy checks server-side.
- `POST /pos/orders/{orderId}/tenders` — record counter tender with amount/type/reference and actor; never marks gateway payment captured.
- `GET /pos/orders/{orderId}/receipt` — authorised receipt representation.

### Payments
- `POST /orders/{orderId}/payment-attempts` — create gateway attempt from persisted order amount; idempotent.
- `GET /payment-attempts/{id}` — scoped payment status.
- `POST /webhooks/payments/{provider}` — provider callback endpoint; validates signature and deduplicates event ID; not user-session authenticated but cryptographically authenticated per provider.
- `POST /payments/{paymentId}/refunds` — manager/owner permission and provider-supported refund process.
- `GET /admin/reconciliation/payments` — mismatches and pending states.

### KDS
- `GET /kds/tickets?stationId=...&status=...` — station-authorised tickets.
- `POST /kds/tickets/{ticketId}/transitions` — state transition with expected version, action and optional reason.
- `GET /events/stream` — authorised SSE/WebSocket event stream; reconnect resync uses API state.

### CRM and loyalty
- `POST /public/loyalty/enroll` — optional phone verification flow; do not enroll customer in marketing automatically.
- `POST /loyalty/consents` — record purpose-specific consent or withdrawal.
- `GET /loyalty/account` — authenticated/verified customer scoped balance/history.
- `POST /loyalty/redemptions` — server validates balance, eligibility and order linkage; idempotent.

### Offline sync
- `POST /pos/sync/batch` — accept a bounded batch of locally queued operations, each with unique client operation ID, device ID, local order ref, last-synced menu version and price snapshot. Server returns per-operation `ACCEPTED`, `DUPLICATE`, or `CONFLICT` plus canonical server IDs. Do not accept browser-provided `payment_status=CAPTURED` or arbitrary price changes.
- `GET /pos/sync/status` — sync cursor/status.

## 3. Error envelope

```json
{
  "error": {
    "code": "QUOTE_EXPIRED",
    "message": "The price quote has expired. Review the updated price before confirming.",
    "details": {},
    "retryable": false
  },
  "requestId": "server-generated-correlation-id"
}
```

Do not expose stack traces, SQL, secrets or cross-tenant object existence in errors.

## 4. Suggested domain error codes

`UNAUTHENTICATED`, `FORBIDDEN`, `NOT_FOUND`, `VALIDATION_ERROR`, `OUTLET_CLOSED`, `ITEM_UNAVAILABLE`, `QUOTE_EXPIRED`, `PRICE_CHANGED_CONFIRMATION_REQUIRED`, `PRICE_FLOOR_BLOCKED`, `OVERRIDE_CONFLICT`, `PAYMENT_PENDING`, `PAYMENT_VERIFICATION_FAILED`, `IDEMPOTENCY_CONFLICT`, `OFFLINE_SYNC_CONFLICT`, `RATE_LIMITED`, `SERVER_UNAVAILABLE`.

## 5. Core invariants for endpoint implementation

- `POST /orders` validates quote expiry and version in the same transaction that creates the order snapshot.
- Payment attempt amount comes from persisted order total, not the request payload.
- Payment webhook processing is idempotent and can tolerate out-of-order events.
- KDS release policy is derived from order/payment state on the server.
- Override endpoint checks permission and price bounds before commit.
- No customer endpoint can access another customer's orders by guessing IDs; use a scoped token/session or authenticated ownership check.
- Realtime events are notifications. On reconnect, clients fetch canonical state.


## 6. Owner-confirmed API behavior (Q01–Q32)

- `POST /public/quotes` returns a five-minute quote with immutable line price/tax snapshots and the relevant configuration versions. Only a defined hard veto affecting a quoted item/config may invalidate it; return a machine-readable reason and require explicit customer confirmation of replacement terms.
- `POST /orders` must allow a separate order for each QR submission. It must persist offline/online price mode, base/menu/tax version snapshots and idempotency metadata. A client never supplies authoritative unit prices.
- Pay-at-counter QR order begins with `payment_status=UNPAID` / order substate `AWAITING_COUNTER_PAYMENT`; KDS visibility is explicit, and prep-before-payment is governed by an outlet setting.
- Online gateway orders cannot route to KDS until the backend has verified the configured successful provider state.
- Multiple tenders are permitted. Add an authenticated endpoint such as `POST /orders/{orderId}/tenders` with tender type, amount, idempotency key and either provider flow reference or external tender reference. Server checks remaining balance atomically. No request may make settled tender allocations exceed the order total; gateway allocations cannot be marked settled from client input.
- Add an idempotent offline sync endpoint such as `POST /offline/sync` for registered devices, with a batch of unique operation IDs and local order snapshots. Server returns per-operation accepted/already-processed/conflict/rejected result. Offline sales use fixed/base menu price snapshots; never silently reprice on sync. Queue-age and legal receipt policy must be enforced once configured.
- Manual discount endpoints must support only one authorised item/order discount under the configured no-stacking rule and log actor/reason. Order totals and tax are recalculated server-side.
- Payment attempts and allocations have their own states and provider references; provider selection is still open. Webhook signature verification, event ID deduplication, out-of-order event safety and reconciliation remain mandatory.
- Staff access uses named accounts and server permissions; manager re-authentication is required for price overrides/refunds. Offline device identity must map to a registered device and current outlet/business.

### API/OpenAPI completeness gate

The YAML OpenAPI file is still a starting skeleton. Before relying on client generation, add complete schemas and paths for: staff identity/permissions; menu and modifier management; price config/baseline and pause/resume; manual override approval; order/KDS transitions; cancellation/refunds; multi-tender allocations; offline sync/reconciliation; discount lifecycle; points loyalty ledger/redemption; daily reports/reconciliation; device registration/revocation; and error/conflict response enums. Every protected route must include explicit security requirements and tenant scope must be derived server-side.
