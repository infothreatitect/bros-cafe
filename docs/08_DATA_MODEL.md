# 08 — Data Model and Persistence Contract

This is a logical model, not a final migration. Use UUID/ULID-style non-sequential primary IDs. Store all money as integer minor units (paise) plus ISO currency code. Store timestamps in UTC and keep the outlet's IANA timezone for local windows/reports.

## 1. Core entities

### `businesses`
- `id`, `name`, `status`, `default_currency`, `created_at`, `updated_at`.
- Represents the future SaaS tenant/business.

### `outlets`
- `id`, `business_id`, `name`, `timezone`, `currency`, `address`, `gst_registration_status`, `gstin` (nullable), `tax_profile_id`, `status`, `created_at`.
- A business may have multiple outlets.

### `users`, `memberships`, `roles` / `permissions`
- User identity and auth-provider reference are separate from outlet membership.
- Membership has `business_id`, optional `outlet_id`, role, status, invitation/activation timestamps.
- Permission checks happen on the server for every action.

### `menu_categories`
- `id`, `business_id`, `outlet_id` or scope policy, `name`, `display_order`, `is_active`.

### `menu_items`
- `id`, `business_id`, `outlet_id`, `category_id`, `sku` (optional), `name`, `description`, `image_key`, `status`, `base_price_minor`, `currency`, `unit_cost_minor` (optional owner-entered cost), `price_floor_minor`, `minimum_margin_minor` or margin rule, `tax_profile_id`, `auto_pricing_enabled`, `dynamic_pricing_excluded`, `created_at`, `updated_at`, `version`.
- Store a base price independently from a dynamic current price.

### `menu_modifiers`, `modifier_groups`, `item_modifier_links`
- Configurable sizes/extras/variants. Modifier price is separately stored and snapshot on the order line. Define whether modifiers participate in demand pricing; MVP recommendation: base item price is dynamic; modifier prices remain fixed unless explicitly configured otherwise.

### `price_rule_configs`
- `id`, `business_id`, `outlet_id`, `menu_item_id` (nullable for category/outlet template), `step_bps`, `max_up_bps`, `max_down_bps`, `high_ratio`, `low_ratio`, `window_minutes`, `minimum_evidence_units`, `minimum_expected_units`, `price_floor_minor`, `enabled`, `version`, `effective_from`, `created_by`.
- Resolve configuration inheritance deterministically; materialise effective rule version for evaluation and order records.

### `demand_baselines`
- `id`, `outlet_id`, `menu_item_id`, `weekday`, `time_slot_start`, `window_minutes`, `estimator`, `expected_units`, `sample_count`, `quality_status`, `model_version`, `calculated_at`.

### `demand_evaluations`
- `id`, `outlet_id`, `menu_item_id`, `window_start`, `window_end`, `actual_units`, `expected_units`, `ratio`, `classification`, `previous_tier`, `proposed_tier`, `committed_tier`, `effective_price_minor`, `veto_reason`, `baseline_version`, `rule_config_version`, `idempotency_key`, `created_at`.
- Unique constraint on evaluation idempotency key.

### `price_states`
- `outlet_id`, `menu_item_id`, `auto_tier`, `effective_price_minor`, `source_type`, `active_override_id` nullable, `state_version`, `updated_at`.
- Composite unique key `(outlet_id, menu_item_id)`.

### `price_events`
- Append-only `id`, `business_id`, `outlet_id`, `menu_item_id`, `old_price_minor`, `new_price_minor`, `base_price_minor`, `source_type`, `reason`, `demand_evaluation_id`, `override_id`, `rule_version`, `actor_user_id` nullable for system, `created_at`, `request_id`.

### `price_overrides`
- `id`, `business_id`, `outlet_id`, `scope_type`, `scope_id`, `override_type`, `value`, `starts_at`, `expires_at`, `reason`, `status`, `created_by`, `approved_by` nullable, `created_at`, `ended_at`, `version`.
- Scope includes item/category/outlet; overlaps must be rejected or resolved explicitly.

### `tables` and `qr_tokens`
- `tables`: `id`, `outlet_id`, `label`, `status`, `capacity` optional.
- `qr_tokens`: `id`, `outlet_id`, `table_id`, `token_hash`, `status`, `issued_at`, `revoked_at`, `created_by`.

### `orders`, `order_lines`, `order_events`
- `orders`: `id`, `business_id`, `outlet_id`, `order_number`/invoice ref, `channel`, `table_id` nullable, `created_by_user_id` nullable, `customer_id` nullable, `order_status`, `payment_status`, `currency`, subtotal/discount/tax/total minor-unit snapshots, `price_quote_id`, `pricing_version`, `source_device_id` nullable, `offline_operation_id` nullable, timestamps.
- `order_lines`: `id`, `order_id`, `menu_item_id`, item name snapshot, quantity, modifier snapshot JSON/rows, `base_price_minor_at_order`, `unit_price_minor`, `discount_minor`, `tax_rate/config snapshot`, `tax_minor`, `line_total_minor`, price source/tier, availability snapshot.
- `order_events`: append-only state/actor/event history.
- Use immutable price/tax snapshots; menu edits never rewrite historic orders.

### `price_quotes`, `price_quote_lines`
- Quote ID/token, business/outlet, expires_at, price/config version, quote state, totals, created timestamp; each line captures item/modifier/quantity/prices/taxes. Quote tokens are not general-purpose access tokens.

### `payments`, `payment_events`, `gateway_webhook_events`, `refunds`
- Payment attempts: internal ID, order ID, provider, provider order/payment IDs, state, expected amount/currency, captured amount, idempotency key, timestamps.
- Webhook event: provider event ID unique per provider, verified status, payload hash/minimised payload, processed status, received/processed timestamps.
- Refund has unique operation reference and provider status; never delete original payment.

### `kitchen_stations`, `kitchen_tickets`, `kitchen_ticket_lines`, `kitchen_events`
- Station routing configuration; ticket state and line-state events; timestamps and staff attribution.

### `customers`, `consents`, `loyalty_accounts`, `loyalty_ledger`
- Customer identity data minimum necessary; phone verification status; normalized phone stored only if needed.
- Consent records purpose, state, wording/version, timestamp and capture source.
- Loyalty account balance is derived or cached from immutable ledger; ledger contains earn/redeem/expiry/adjustment, amount, order reference, actor and reason.

### `audit_events`
- Append-only log of actor, tenant/outlet, action, entity, before/after summary, reason, timestamp, request ID, device/session context as appropriate. Avoid unnecessary raw PII/secrets.

### `sync_operations`
- `device_id`, `business_id`, `outlet_id`, unique `client_operation_id`, payload hash, accepted status, server result, conflict reason, received_at, completed_at.

## 2. Relationship overview

```mermaid
erDiagram
  BUSINESSES ||--o{ OUTLETS : contains
  BUSINESSES ||--o{ MEMBERSHIPS : grants
  OUTLETS ||--o{ MENU_ITEMS : offers
  MENU_CATEGORIES ||--o{ MENU_ITEMS : groups
  MENU_ITEMS ||--o{ PRICE_STATES : priced_at
  MENU_ITEMS ||--o{ PRICE_RULE_CONFIGS : configured_by
  MENU_ITEMS ||--o{ DEMAND_EVALUATIONS : measured_by
  MENU_ITEMS ||--o{ PRICE_EVENTS : changes
  OUTLETS ||--o{ TABLES : contains
  TABLES ||--o{ QR_TOKENS : identified_by
  OUTLETS ||--o{ ORDERS : receives
  ORDERS ||--|{ ORDER_LINES : contains
  ORDERS ||--o{ PAYMENTS : paid_by
  ORDERS ||--o{ KITCHEN_TICKETS : routed_to
  CUSTOMERS ||--o{ ORDERS : places
  CUSTOMERS ||--o| LOYALTY_ACCOUNTS : may_have
  LOYALTY_ACCOUNTS ||--o{ LOYALTY_LEDGER : records
```

## 3. Data integrity rules

- All child records must inherit tenant scope through trusted parent IDs and server validation.
- Unique per-provider webhook event IDs prevent duplicate processing.
- Unique quote/order idempotency keys prevent duplicate creates.
- Money fields are non-negative except explicit signed ledger/event fields where documented.
- `effective_price_minor` cannot be written by arbitrary frontend input.
- Historic order line snapshots are immutable except via a formal correction/refund event.
- `price_events`, `order_events`, `payment_events`, `loyalty_ledger` and `audit_events` are append-only to application roles.
- Index typical queries by `(outlet_id, created_at)`, order status, KDS station/status, item/time window, payment state, and tenant-scoped foreign keys.

## 4. Retention and deletion

Define retention periods with legal/accounting advice. Order, tax, payment and audit records may need retention for statutory/business requirements. Customer profile and marketing data should be minimised and have a documented deletion/de-identification workflow that does not corrupt required financial records. Do not retain complete payment webhook bodies indefinitely by default; store only what operations and dispute resolution require.


## 5. Owner-confirmed data requirements from Q01–Q32

The following fields/entities are implementation requirements for the final relational schema; they extend the logical list above and are not yet a substitute for reviewed migrations.

### Pricing baseline and overrides

- `demand_baselines.source_type`: `MANUAL_PROVISIONAL` or `HISTORICAL`; include `created_by`, `reason`, `valid_from`, `valid_to`, baseline version, observation window count and state.
- `price_rule_configs`: enforce 5% `step_bps=500`, automatic `max_up_bps=1000`, `max_down_bps=1000`, 15-minute evaluation, high ratio 1.50, low ratio 0.50, min high evidence 3 units, minimum expected units 2 per window; values are stored as integer basis points/decimals and validated server-side.
- Owner emergency overrides need separate owner-only permission and explicit absolute floor/ceiling fields/config, mandatory reason and high-severity audit event. They may exceed the automatic envelope but never bypass absolute/legal/safety constraints.
- Quotes record a five-minute expiry and the relevant price/menu/modifier/tax configuration versions. An immutable quote changes only through an explicit invalidation/requote flow.
- Offline order lines require `price_mode=OFFLINE_FIXED_BASE`, `base_price_version`, `tax_config_version`, local timestamp, device and named user; preserve actual `unit_price_minor`/tax snapshot after sync. Do not rewrite this snapshot on conflict.

### Orders, kitchen and tenders

- `orders` should distinguish `order_status`, `payment_status`, `sync_status`, `channel` and `kitchen_status`/ticket relation. Pay-at-counter QR orders use `AWAITING_COUNTER_PAYMENT` visibly until payment/authorized prep policy is satisfied.
- One KDS station is in MVP. Canonical station state enum: `NEW`, `ACCEPTED`, `PREPARING`, `READY`, `SERVED`/`HANDED_OFF`, and `CANCELLED` as an auditable terminal state. Final spelling should be normalized in the API/schema.
- Add `payment_allocations` (or equivalent) for multi-tender orders: `id`, `order_id`, `tender_type`, `amount_minor`, `currency`, `allocation_state`, provider/payment reference or external receipt reference, actor, timestamp, idempotency key. Enforce that settled allocations do not exceed amount due; order settlement requires the total of valid settled allocations to equal the due amount.
- Refund records must link to original payment/allocation; sum of refunds cannot exceed the eligible settled amount. Mixed-tender allocation/refund policy is a pre-live-payment detail.
- Add discount record/snapshot fields for discount type, fixed/percentage value, reference subtotal/line, computed amount, reason, actor, approval, tax recomputation reference and reversal linkage. Do not mutate the original order snapshot.

### Offline operation and security

- `devices`: registered device ID, business/outlet scope, status/revocation, platform/version metadata, registration and last-seen times. Never trust client-provided device IDs without registered-device authorization.
- `sync_operations` must persist client operation ID, payload hash, local recorded time, server receive/decision time, sync result and a durable conflict code. Replays return the original result.
- Local offline data must remain minimal and recoverable; maximum queue age/capacity are configuration fields still to determine. A lost device must be revocable.

### Points loyalty

- Use points ledger only for MVP. Store rule version on every earn/redeem/reversal/expiry entry; do not expose a writable balance field to the client. Earn rate, reward threshold/value and expiry are configuration values that must be chosen before activating redemptions.

### Schema acceptance constraints

1. Money uses integer paise and explicit `INR` currency for the India pilot; no floating-point money arithmetic.
2. Payment state, order state, KDS state and offline-sync state remain separate.
3. Tenant/outlet scope is enforced on all new entities.
4. Immutable sale snapshots survive menu edits and offline reconciliation.
5. Append-only audit events cover pricing/override, discounts, tenders, refunds, sync conflicts, staff identity and support access.
