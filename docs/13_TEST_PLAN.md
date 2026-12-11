# 13 — QA, Test Plan and Release Gates

## 1. Testing strategy

Automate domain logic first, then API/integration tests, then end-to-end and real hardware tests. Pricing calculations and payment state transitions deserve high test coverage because errors affect money and trust.

## 2. Pricing unit tests

- Base tier produces base price.
- Each positive/negative tier is calculated from base, not prior price.
- Repeated high windows cap at +10%; repeated low windows cap at -10% and floor.
- Prices never violate configured step/envelope/floor.
- Missing/weak baseline produces UNKNOWN and no movement.
- Ratio boundaries 0.50 and 1.50 are NORMAL; just below/above are classified as expected.
- Insufficient sales evidence prevents a high increase.
- Sold-out/paused item, pricing pause, stale data and active override veto auto movement.
- Normal transition follows documented hysteresis policy.
- Rounding in paise and tax calculation is deterministic.
- Two overlapping overrides are rejected or resolved according to explicit priority.
- Override expiry resumes current engine state, not stale prior price.
- Duplicate scheduled job does not move tier twice.
- Concurrent override and worker updates cannot overwrite each other silently.

## 3. Order/POS tests

- Client-supplied price/total/tax fields are ignored or rejected.
- Server revalidates quote, modifiers, availability and permissions.
- Order item snapshots do not change after menu/pricing changes.
- Expired price quote returns refresh/confirmation requirement.
- Duplicate order request with same idempotency key returns same order result.
- Cancelled/voided/refunded sales are excluded from demand according to policy.
- POS order with each allowed tender transitions correctly.
- Discount/void/refund permissions are enforced server-side.

## 4. Payment tests

- Gateway initiation uses server order total.
- Invalid webhook signature rejected.
- Duplicate webhook event processed once.
- Out-of-order webhook does not regress captured/refunded state.
- Browser success redirect without verified provider status does not confirm payment.
- Gateway timeout/unknown status enters pending/reconciliation state.
- Mismatched amount/currency/reference is quarantined for investigation.
- Full refunds in MVP through the selected provider and approved workflow; partial/item-level refunds are out of scope by default. Test failed full-refund retry and provider reconciliation.
- No duplicate kitchen ticket on repeated payment callback.
- External terminal tender is labelled separately from integrated gateway capture.

## 5. QR and security tests

- Invalid/revoked QR token rejected.
- QR token cannot access previous customer's order or another outlet.
- Guessing order/quote IDs cannot read other customer data.
- Rate limit on quotes/order submission and OTP endpoints.
- XSS payload in menu item, notes and customer name is safely rendered.
- CSRF/CORS/auth/session behaviors are tested for chosen architecture.
- Cross-tenant read/write tests for every resource family.

## 6. KDS tests

- Correct station routing for mixed-station order.
- Reconnecting station fetches current state.
- Duplicate event does not duplicate ticket.
- Invalid state transitions are rejected.
- Cancellation after prep follows permission/policy.
- Ready/handoff state appears correctly on customer/order tracking view.

## 7. Offline/sync tests

- App visibly enters offline state.
- Offline orders receive unique client operation IDs.
- Same batch replay creates no duplicate orders.
- Conflicting menu/price version creates a visible conflict.
- Gateway cannot be marked paid offline without trusted evidence.
- Reconnect flushes queue safely and handles partial failures.
- Browser storage eviction/device loss is documented as a limitation and recovery path exists.
- Invoice number/receipt behavior validated with CA before live offline sales.
- If full multi-device offline mode is claimed, test LAN loss, WAN loss, local server loss, restart, duplicate device sync and recovery on actual hardware.

## 8. Performance and resilience tests

- Pricing worker evaluates pilot menu with no duplicate transitions.
- Realtime clients reconnect and recover state.
- Load test burst of QR quote/order submissions at rush peak.
- Database restart/transient error does not lose a committed payment/order.
- Backups can be restored in a non-production test environment.
- Slow mobile connection and small-screen checkout testing.

## 9. Release gates

Do not enable live automatic pricing until:
- pricing tests pass and price audit log is queryable;
- owner pause switch works;
- quote lock/expiry behavior is tested;
- order snapshots are immutable;
- price floor is configured for all auto-enabled items;
- customer-visible price explanation is approved;
- staff is trained on overrides and offline fallback.

Do not enable production gateway payments until provider sandbox and webhook tests pass, live credentials are stored server-side, callback domain is configured and reconciliation owner is assigned.

Do not claim offline operation beyond the actually tested contract.


## 10. Additional tests from owner answers Q01–Q32

### Pricing and quote tests

- Demand counts order lines only at the configured workflow-acceptance transition; drafts/abandoned carts never count; pre-preparation cancellation/void reverses the counted units; late refund does not rewrite a closed historical evaluation.
- Manual provisional baseline is versioned/audited; no baseline yields UNKNOWN; switching to a historical baseline occurs only after the configured minimum comparable windows and produces an audit event.
- HIGH never moves price without all three guards: ratio >150%, at least 3 eligible units, expected rate >=2 units/window. Exact boundary and floor/cap tests must pass.
- Percentage overrides calculate from base, not effective price. Ordinary manager overrides remain in envelope; owner emergency override requires owner permission/reason and remains within absolute floor/ceiling.
- Priority arbitration follows the Q06 order; lower-priority rules do not stack. Pause freezes online effective price; resume moves at most one tier/evaluation.
- Quote remains immutable for five minutes unless a hard veto affecting its contents applies; changed quote requires customer confirmation.
- Rounding to paise is deterministic with half-up behavior; no floating-point money calculations.

### Orders, kitchen, tenders and discounts

- Unpaid QR order appears with an unpaid badge; preparation behavior follows outlet config and defaults to disabled until set.
- An online order never reaches KDS based on browser redirect alone. Late/duplicate payment success creates neither duplicate orders nor tickets.
- Each QR submission creates a distinct table-linked order; no merge/split-bill APIs are exposed in MVP.
- Multi-tender checkout permits multiple allocations but rejects allocation totals above amount due; paid status requires settlement of the full amount; failed/pending gateway allocations are not treated as settled.
- Refund amount cannot exceed the linked original tender; mixed-tender refund allocation uses the approved policy.
- Discount stacking is rejected; each discount records reason/actor and is reversed through a ledger/event, not mutation of the original sale.
- KDS enforces the one-station status path and retains cancelled tickets.

### Offline tests

- While offline, dynamic price ticker/pricing changes and QR/gateway initiation stop; eligible POS/takeaway sales use last-synced base/fixed menu prices and tax snapshot.
- Offline order saves device/user/time, menu/base-price/tax versions and idempotency key. Reconnect never silently recalculates/rewrites the confirmed sale; a version/tax conflict becomes a visible manager review item.
- Duplicate and partially failed sync batches are safely retried; revoked/unregistered device writes are rejected; queue age/capacity policies are enforced once configured.
- Offline final invoice cannot be enabled before CA-approved invoice policy is set. Validate provisional receipt/blocked sale path according to the selected policy.

### Security, operations and pilot tests

- Named staff action attribution, manager re-auth for override/refund, idle lock and staff session revocation work.
- Points earn/redeem/reversal is atomic under concurrency and refund; no duplicate redemption, no negative balance and no cash/transfer capability.
- Customer deletion/access request respects retention obligations without deleting required financial audit records; marketing consent withdrawal stops marketing use.
- Broad browser/printer claim is tested against actual pilot devices; unsupported direct printer/cash drawer capabilities are documented rather than silently assumed.
- Rehearse daily payment/sales reconciliation, cash variance log, incident escalation, audited support access and backup restore before pilot.
- Pilot experiment records baseline-period metrics before numeric targets are frozen; stop conditions include any billing mismatch, duplicate payment/order, customer harm or price-rule violation.
