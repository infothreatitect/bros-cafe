# 04 — Dynamic Pricing Engine Specification

**Critical document.** Pricing logic is business-critical, must execute server-side, and must be unit-tested independently of UI.

## 1. Principles

- Transparent, bounded, deterministic and explainable.
- Use the item's configured base price as the reference. Never repeatedly multiply the latest price (no compounding drift).
- One price state per item/outlet (and one active override policy per scope according to precedence rules).
- No retroactive repricing of a confirmed order.
- No automatic pricing without sufficient history and data quality.
- Item availability, margin floors, owner pause, current promotion and kitchen capacity can veto a price movement.
- Automatic price changes are not customer-personalised. Customers ordering the same item at the same outlet during the same effective price window receive the same menu price, subject to a valid locked quote.

## 2. Configuration per item/outlet

Required fields:
- `base_price_minor` — base price in paise.
- `auto_pricing_enabled` — boolean; default false until baseline is reliable and owner enables it.
- `step_bps` — default 500 basis points (5% of base).
- `max_up_bps` — default 1000 (10% above base).
- `max_down_bps` — default 1000 (10% below base), subject to price floor.
- `price_floor_minor` — owner/accountant-approved minimum allowed menu price; required before auto discounts can activate.
- `high_demand_ratio` — default 1.50.
- `low_demand_ratio` — default 0.50.
- `evaluation_window_minutes` — default 15.
- `cooldown_windows` / transition policy — proposed default described below.
- `minimum_evidence_units` — proposed default 3 sold units in a high-demand window.
- `minimum_expected_units` — proposed default expected volume of at least 2 units/window before ratio-based decisions.
- `availability_status` — available, paused, sold out, hidden.
- `pricing_mode` — manual, automatic, paused.

All percentage configuration is stored as integer basis points to avoid floating-point drift.

## 3. Demand baseline

### Actual sales velocity

For an item and outlet, calculate eligible units sold in the latest completed window, divided by window duration. Owner-confirmed Q01 rule: count confirmed, non-void order-line quantities when an order is accepted into the café workflow; exclude drafts and abandoned carts. Reverse demand for cancellations/voids before preparation. Retain late cancellation/refund data as audit events but do not rewrite closed historical windows. Exclude test orders and unconfirmed carts.

### Expected demand

Owner-confirmed Q02 rule: for a new item/outlet, a manager may enter a temporary expected-units-per-15-minute baseline while historical data is insufficient. Store the manual baseline value, creator, reason, version, start/end validity and source=`MANUAL_PROVISIONAL`. The baseline is not an unlogged override: it must be visible in the audit UI.

1. Once at least four valid comparable weekday/time windows exist, the system may calculate the historical baseline from the median of comparable completed windows; recommended starting point is same weekday and same 15-minute slot over recent comparable weeks.
2. Historical observations must exclude abnormal closures, test orders and clearly tagged exceptional promotions, and the chosen observation set must be auditable.
3. Record baseline source/version for every demand evaluation. A missing baseline is UNKNOWN, never LOW.
4. If there is neither a valid manual provisional baseline nor sufficient historical history, do not automatically move the price.
5. The move from manual to historical baseline should be visible and logged; keep the four-window switch-over as an initial implementation rule subject to pilot validation.

## 4. Demand classifications

For each completed 15-minute evaluation window:

- **HIGH:** `actual_units / expected_units > 1.50`, the expected volume is sufficiently reliable, at least the configured minimum evidence has sold, item is available, automation is enabled, and no veto applies.
- **LOW:** ratio `< 0.50`, baseline reliable, minimum data policy satisfied, item available, discount remains above price floor, and no veto applies.
- **NORMAL:** ratio from 0.50 through 1.50 inclusive, or not enough evidence to make a confident decision.
- **UNKNOWN:** baseline missing/unreliable, service data stale, clock/window not complete, source data inconsistent, or outlet not connected. UNKNOWN means no automatic movement.

Ratio thresholds are defaults from the owner's chosen option and can be configured. Equality is treated as NORMAL.

## 5. Price tier/state machine (proposed default)

Represent automatic tier `tier` as an integer from -2 to +2. The effective auto price is derived from base price and tier, not prior price:

`auto_price = round_to_minor_unit(base_price * (1 + tier * step_bps / 10000))`

Clamp tier to the configured positive/negative limits and then enforce the item price floor. If the floor would be breached, do not produce that tier; record a blocked decision.

At every valid evaluation:

- HIGH: increase tier by one, up to +2.
- LOW: decrease tier by one, down to -2, only if the calculated price remains above the floor and the item is not capacity/availability constrained.
- NORMAL: move one tier toward zero (e.g., +2 → +1, +1 → 0, -2 → -1, -1 → 0). This is the proposed anti-whiplash rule; confirm/tune after pilot review.
- UNKNOWN or veto: leave tier unchanged, or return to base only if a separate owner-configured safety policy requires that behavior. Log the reason.

A persistent HIGH state can reach +10% after two completed high windows; persistent LOW can reach -10% after two low windows. Price does not move on every order; evaluation happens at the scheduled interval only.

## 6. Rounding and display

- Store money as integer paise.
- Apply a specified rounding method consistently (recommend half-up to paise, then show two decimals only if needed).
- Tax calculation happens after the effective menu price is determined, following outlet tax configuration.
- Do not use client-side calculations as authoritative totals.

## 7. Veto conditions (auto engine must not change price)

- Owner/manager has paused automatic pricing at item/category/outlet scope.
- An active manual override or promotion owns that scope.
- Baseline/data quality is insufficient or telemetry is stale.
- Item is sold out, unavailable, or quantity cannot be reliably fulfilled.
- Configured minimum evidence is not met.
- Price floor or maximum increase/decrease would be violated.
- Outlet is in offline mode or the server cannot commit an authoritative price state.
- Manager has frozen pricing for an event or incident.
- The item is explicitly excluded from dynamic pricing.

If kitchen backlog/capacity signals are added, the capacity rule must be specified and tested before it can veto price changes. Do not infer capacity from incomplete KDS data.

## 8. Manual overrides and precedence

Owner-confirmed Q06 priority, highest to lowest:

1. Unavailable/safety/legal/configuration/owner-hold veto.
2. Owner emergency fixed-price override. This may exceed the automatic ±10% envelope only under Q05: a separately configured hard floor and hard ceiling must be enforced; mandatory reason and high-severity audit event are required.
3. Active manager fixed-price override (within the permitted envelope).
4. Active manager percentage override (calculated from base price; within the permitted envelope).
5. Scheduled happy-hour/promotion.
6. Automatic demand tier.
7. Base price.

Only one price instruction wins; do not stack price rules. Lower-priority active rules remain visible as suppressed in the audit/manager panel. An owner emergency override cannot bypass legal, tax, safety, or absolute configured bounds.

Override fields: scope, type (`PERCENT_DELTA` or `FIXED_PRICE`), value, starts_at, expires_at, priority, reason, created_by, approval metadata, status, created_at, ended_at. Overlapping overrides must be rejected or explicitly resolved by priority; never rely on accidental query ordering.

When override expires, re-evaluate current demand state and resume the current auto tier subject to guards. Do not restore a stale price snapshot from before the override.

## 9. Price quote/cart lock

Proposed default: 5-minute quote expiry.

- Server issues a quote with a unique quote ID, item IDs, quantities, modifiers, effective unit prices, taxes/fees, totals, pricing version, outlet, issued_at and expires_at.
- Client shows the expiry/refresh state; it may display a countdown but cannot extend the quote itself.
- Before checkout/order creation, server validates that the quote is valid, unexpired, tenant/outlet-correct and unmodified.
- If it expired or inventory changed, server issues a refreshed quote. If the payable price changes, clearly show the difference and require customer confirmation.
- Once order is confirmed, item price, tax basis, discounts and total are snapshot fields; automatic price changes cannot mutate them.
- Gateway amount is created on server from the authoritative order total, not from a client number.

## 10. Event and audit records

Each evaluation should record:
- evaluation ID, outlet/item, time window, actual units, expected units, ratio/classification, baseline version/data quality, previous tier, proposed tier, committed tier/current price, veto/decision reason, pricing config version, worker execution ID.
- A price-change event only when effective price changes, with old/new price and source.
- A manual action records actor, action, scope, old/new values, reason, expiry, request ID and timestamp.

Telemetry and price events should be append-only. Corrections are added as compensating events, not silent edits.

## 11. Failure behavior

- Job runs at least once safely: evaluation has a unique `(outlet_id, item_id, window_start, config_version)` key or equivalent idempotency guard.
- If a job fails, retry without duplicate tier movement.
- Never calculate a movement from a partial/in-progress window.
- If the worker is late, process missed windows only under an explicit catch-up policy; recommended default is to skip stale windows rather than applying several delayed price moves at once.
- If price state cannot be persisted, do not publish the candidate price.
- Customer menu uses last committed server price only while online; when offline, QR checkout is unavailable.

## 12. Example

Base price ₹180. Step is 5% of base = ₹9. Allowed tiers are -2 through +2, subject to floor.

- tier -2 = ₹162; tier -1 = ₹171; tier 0 = ₹180; tier +1 = ₹189; tier +2 = ₹198.
- Three qualifying HIGH windows do not exceed ₹198.
- NORMAL at tier +2 returns to +1, then 0 across two valid windows.
- If price floor is ₹170, tier -2 is blocked and effective minimum is at least ₹171 or the configured floor behavior specified by the business rounding rule.

## 13. Acceptance criteria

- Identical inputs and config yield identical output.
- No compounded percentage drift.
- Automatic price never crosses configured limits/floor.
- Missing baseline never triggers a low-demand discount.
- Pausing the engine blocks new automatic movements immediately after the server commits the pause.
- An override wins during its active period and automatically expires.
- A quote expiring cannot be confirmed at its old price without an allowed valid lock policy.
- Confirmed order line prices remain unchanged after later price events.
- Replayed evaluation jobs do not move tier twice.
- Every committed decision is traceable and explainable.


## 11. Owner-confirmed questionnaire decisions (Q01–Q10)

This section overrides earlier draft/proposed wording where they differ.

- **Demand counting:** confirmed accepted non-void order-line quantities; drafts/abandoned carts excluded; pre-preparation cancellations/voids reverse demand. Late cancellations/refunds are audit data and do not rewrite closed windows.
- **Provisional baseline:** a manager may set expected units per 15-minute window while historical data is insufficient. Record source, version, author, reason and validity. Four valid comparable windows is the initial switch-over threshold to a historical median, subject to pilot validation.
- **Evidence before an increase:** HIGH requires actual/expected `> 1.50`, at least 3 eligible units in the completed 15-minute window, and expected demand of at least 2 units/window. Otherwise hold the tier. LOW requires ratio `< 0.50` and all data/floor guards.
- **Percentage override reference:** current base price only, never the current effective price.
- **Owner emergency limit:** owner can exceed the automatic ±10% envelope only between a separately configured absolute floor/ceiling, with reason and high-severity audit. Managers cannot exceed the ordinary envelope. Absolute legal/safety/tax constraints remain non-bypassable.
- **Quote TTL:** five minutes. A quote's price cannot mutate during TTL. Only a hard veto that affects an item/config in that quote can invalidate it; explain and reconfirm replacement price.
- **Pause/resume:** pause freezes the last committed online effective price and halts automatic moves. Resume from fresh valid data at no more than one tier per evaluation.
- **Tier movement:** HIGH/LOW one tier per completed window; NORMAL one tier toward base; use hysteresis/cooldown. Values are base-relative, not compounded.
- **Money arithmetic:** integer paise and integer basis points; half-up rounding to paise at the final menu-price calculation; enforce floor/ceiling after the calculation. Tax/invoice rounding remains CA-configured.

### Added deterministic guards

1. Price evaluation uses a unique `(outlet_id, menu_item_id, window_start, rule_version)` idempotency key, so retries cannot move a tier twice.
2. Insufficient baseline/evidence or stale source data yields `UNKNOWN`/HOLD, not LOW.
3. The fixed/base offline menu price rule in Q23 is not an online price-tier state. An offline order snapshot must store the offline price mode and base-price version; reconnection must not retroactively reprice the sale.
4. Owner emergency fixed-price override requires a distinct permission, confirmation step and reason. No frontend-only enforcement.
