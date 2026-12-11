# 19 — Gap Analysis and Implementation Gates

## Status update — owner answered Q01–Q32 (2026-10-27)

The questionnaire has been answered and the selected rules are propagated in `21_OWNER_ANSWERS_AND_RESOLVED_RULES.md` and affected module addenda. Do not continue to describe Q01–Q32 as wholly unanswered. However, **answered is not the same as production-ready**: the following P0/P1 sub-decisions remain open.

### Still open before affected production logic

1. **Gateway:** choose provider and merchant account after verifying eligibility, captured/paid state mapping, refunds, settlements and sandbox (Q17).
2. **Tax/invoice:** accountant/CA must approve outlet GST profile, tax rounding, invoice fields/numbering and the actual offline policy (Q18/Q20).
3. **Price limits:** configure absolute floor/ceiling, cost source and owner emergency permission. The owner emergency exception may exceed the ordinary automatic ±10% envelope, but cannot bypass absolute/legal/safety limits (Q05).
4. **Mixed tenders:** design and test per-tender allocations, failed/pending portions and refunds back to original tenders before live gateway use (Q15/Q21).
5. **Offline:** use fixed/base menu price—not last dynamic tier price—from last-synced configuration; never silently reprice offline-confirmed sales. Set queue age/capacity and confirm base price is the intended static price reference (Q22–Q24).
6. **Hardware:** owner chose broad modern browser/printer compatibility without certification. This cannot be guaranteed across all printer APIs, OSes and cash drawers; physically test pilot devices and define supported printing scope (Q25).
7. **Loyalty/data:** set points earn/redeem/expiry values and concrete customer data retention/deletion timelines (Q26/Q28).
8. **Stack/API:** choose exact technology stack; complete all OpenAPI routes/schemas including multi-tender and offline sync (Q30).
9. **Pilot gates:** establish numerical success and stop thresholds after stable-price baseline but before live dynamic-pricing experiment (Q31).

### Key updates against the original gap list

- Demand baseline is manager-entered provisionally for new items; four comparable windows is the proposed switch-over to history (Q02=C).
- Owner can exceed the automatic ±10% envelope only through a restricted owner emergency override with hard floor/ceiling and high-severity audit (Q05=B).
- Quotes are immutable for five minutes except a hard veto affecting their contents (Q07=A).
- Multi-tender payments are in MVP (Q15=B), replacing any earlier one-tender assumption.
- Offline POS uses fixed/base menu prices from last-synced base price, overriding any earlier wording that suggested using the last dynamic effective price (Q23 custom).
- Points-based loyalty is selected; the loyalty parameter values remain open (Q26=A).
- Hardware goal Q25=B is recorded but carries a known compatibility risk; no claim of “any printer” should be made without testing.


**Review date:** 27 October 2026  
**Reviewed:** numbered documents 01–18, README, CHANGELOG, and `specs/openapi.yaml`  
**Status:** audit of the draft documentation; recommendations here do not silently replace owner decisions.

## 1. Audit conclusion

The package is a strong requirements baseline, but it is **not yet a complete implementation contract**. Many important principles are defined; a number of exact decisions, transition rules, schemas, and cross-module edge cases remain open. Do not enable live automatic repricing or production payments until the relevant gates below are closed and tested.

The gaps are not all blockers for every coding task. Foundation work can begin after the stack is selected, but each feature must not be considered complete until its own decisions and acceptance tests are approved.

## 2. P0 — Decide before implementing the affected core logic

### 2.1 Dynamic pricing semantics — response recorded; implementation cases remain

The owner has answered the pricing questions. The current normative rules are in `04_PRICING_ENGINE.md` and summarized in `21_OWNER_ANSWERS_AND_RESOLVED_RULES.md`. The remaining implementation cases are:

1. Define the exact workflow state that means “accepted into the café workflow” for demand counting, and handle complimentary items, late refunds and orders queued offline.
2. Define how base-price edits interact with a current tier, active overrides, quotes and price floors. Use version checks and one transaction so admin edits cannot race the pricing worker.
3. Configure the actual absolute price floor/ceiling, item cost source, owner emergency permission and manager limits before enabling affected items.
4. Choose the provisional-baseline expiry/review process and confirm the four-valid-window historical switch-over behavior against the pilot.
5. Choose the cooldown duration and exact outlet-local evaluation boundary/missed-window policy; preserve idempotency so retries never move a tier twice.
6. Define versioned realtime payloads and reconnect/resync behavior for price events. The database commit is authoritative; animation is not.
7. Keep owner emergency overrides outside the routine ±10% envelope only under Q05's explicit owner-only permission, absolute hard floor/ceiling, mandatory reason and high-severity audit. Legal/safety constraints are never bypassable.
8. Preserve five-minute quote immutability except for hard vetoes affecting quoted items/configuration; replacement pricing requires explicit customer confirmation.

### 2.2 Order, payment and kitchen state machines

Q11–Q16 decisions are recorded, but the final state-transition contract remains incomplete. Add allowed-transition tables for orders, order lines, payment attempts, refunds, tenders, offline sync, kitchen tickets and kitchen-ticket lines. For every transition define actor/system, prerequisites, side effects, retry/idempotency behavior, audit event, and invalid-transition response. Keep order, payment, refund, tender, kitchen and sync states separate.

Resolve these specific cases:

- Owner decisions now confirmed: unpaid pay-at-counter QR orders can appear on KDS with unpaid state and outlet-configured prep policy; online orders require server-verified provider success; whole-order cancellations/full refunds only by default; one kitchen station; multiple tenders per order are included; each QR submission is a separate order.
- Remaining: exact canonical state enums; mixed-tender refund allocation; provider-specific pending/late-success state mapping; exact KDS transition validation; failed checkout expiry; and the precise order transition that counts as “accepted into café workflow” for demand.

### 2.3 Taxes, discounts, invoice and receipts

Before production billing, the café's CA/accountant must approve the actual outlet configuration. The draft correctly leaves this open; it is not complete until resolved.

- Define whether displayed menu prices are tax-inclusive or tax-exclusive for the approved business configuration.
- Define tax-component/rate selection and versioning, rounding method, line-level versus invoice-level rounding, and treatment of discounts before/after tax.
- Specify simple discount behavior: fixed amount vs percentage, item vs order scope, manager permission, validity period, stacking order, limits, price-floor interaction, tax treatment and refund reversal. A discount API is mentioned but a complete discount model is absent.
- Decide service charge/tip policy (recommended: leave out of MVP until separately approved), receipt fields, invoice/receipt numbering and financial-year behavior.
- Define offline receipt behavior and uniqueness with the CA before allowing an offline sale to produce a legally final tax invoice.
- Define whether partial refunds, credit notes or corrected invoices are supported in MVP; otherwise mark them unsupported and provide a manual escalation path.

### 2.4 Payment provider and financial operations

The owner selected integrated gateway payment for the initial pilot, but the provider remains open. Before implementing the provider adapter, decide provider, merchant account, supported methods, authorised/captured behavior, refunds, partial refunds, timeout semantics, webhook authentication, settlement reporting and sandbox/live onboarding.

Add explicit rules for payment attempt expiry, multiple attempts on one order, abandoned checkout, late success after cancellation, duplicate/overlapping refunds, chargeback/dispute handling (even if initially manual), settlement discrepancies and who owns daily reconciliation. Preserve the distinction between a manually recorded external tender and a provider-verified payment.

### 2.5 Offline POS contract

The selected baseline is offline-capable POS, but the approved contract should say **offline-lite unless further designed**:

- A single device queues eligible POS orders locally using its last-synced menu/price snapshot.
- Automatic pricing, QR checkout and integrated gateway initiation pause while disconnected.
- Define what is permitted for external terminal tenders when the terminal may or may not itself be online.
- Define device registration, local-user/session expiry, queue encryption where available, local storage eviction/device loss, maximum queue age, conflicts, retries, and staff resolution actions.
- Conflict policy is confirmed at a high level: preserve the confirmed offline sale snapshot and never silently reprice it; flag menu/base-price/tax/availability/permission conflicts for review. Exact tax invoice reconciliation follows the CA-approved policy.
- Decide whether local receipt numbers are provisional or use a CA-approved preallocated scheme.
- Do not advertise multi-device offline KDS unless a local LAN gateway/server and its security, backup and recovery requirements are designed and tested.

## 3. P1 — Define before completing the relevant feature

### 3.1 Data model and API contracts

The data model is logical, not a final migration design. Add or explicitly exclude entities needed by chosen behavior, likely including:

- Tax profiles/components and effective-dated tax configuration (the current model references `tax_profile_id` without defining the complete tax-profile entity).
- Discount/promotion rules and redemptions if discounts are in MVP.
- Device registration, offline queue metadata and sync-conflict resolution history.
- Cash sessions/shifts and cash-drawer movements if daily close and tender reconciliation are supported.
- Invoice/receipt documents and numbering sequence allocation where required.
- Loyalty scheme configuration/reward definitions and verified-identifier/OTP attempt controls.
- Customer-facing order-status capability/session tokens and their expiry/revocation policy.
- Feature flags or explicit outlet configuration for optional workflows.

Then define field types, nullability, foreign keys, delete/update policy, uniqueness constraints, tenant scoping, indexes, transaction boundaries and migrations. JSON snapshots should be versioned and schema-validated, not treated as arbitrary data.

The OpenAPI file currently defines nine paths and twelve schemas after adding multi-tender and offline-sync skeletons; it remains a partial contract and is not complete enough for full client generation. `09_API_CONTRACT.md` lists substantially more endpoints. It is a skeleton, not a full generated-code contract. The selected broad browser/printer compatibility goal must be narrowed to an honest, tested support statement because arbitrary printer/cash-drawer control cannot be guaranteed by web standards. Expand it to cover every implemented route, payload, response, error and authorization requirement. Align the menu route (`/public/menu` vs `/outlets/{outletId}/menu` in the logical contract), specify authenticated security on all protected routes, and define request/response schemas for KDS transitions, staff administration, refunds, loyalty, reports, pricing pause, offline sync and reconciliation.

### 3.2 Authentication, permissions and support access

The role matrix is a useful starting point. Before release, define exact permission names and default grants; invitation, deactivation and former-employee session revocation; password reset/MFA policy; session expiry and reauthentication for refunds/price overrides; staff PIN vs password if required at the POS; rate limits and lockout for phone OTP; and time-bound, reason-coded platform support access. No action affecting money or prices should rely only on hidden UI controls.

### 3.3 CRM and loyalty

Points-based loyalty is selected for MVP (Q26=A), not stamps. Specify earning eligibility, points rate, qualifying spend, rounding, expiry, redemption value, order amount limits, minimum spend, refund/cancellation reversal, discount/loyalty stacking, concurrent redemptions and manual adjustments. Define customer duplicate resolution, phone change, account recovery, consent withdrawal, deletion/de-identification requests and data retention. Provider and costs for OTP/transactional messaging must be selected if those workflows launch.

### 3.4 Menu, availability and modifiers

Define modifier-group validation (required/optional groups, min/max selections, mutually exclusive options, quantity limits), pricing and tax treatment for modifiers, and what happens if a modifier changes after a quote. Define whether allergens/dietary information is supported as a required field or optional informational data. Choose whether MVP uses manual sold-out/paused status only or simple quantity-on-hand; do not let untrusted or stale stock data drive pricing.

### 3.5 Operational close and reporting

Define business day boundaries using outlet timezone, shift opening/closing, cash reconciliation, correction/void/refund approval, reopened order behavior, report cut-off rules and exports. If shifts/cash drawers are out of scope, state that the first pilot reconciles payment methods through the daily report and an external process.

### 3.6 Real-time, notifications and hardware

Choose SSE/WebSockets/polling and publish a versioned event contract with reconnect recovery. Decide whether customer order updates need live push or periodic refresh. Verify intended browser/device/printer/cash-drawer hardware before selecting dependencies; document print/reprint behavior and failures. Add a hardware smoke-test checklist for the actual café network.

### 3.7 UI/accessibility details

The UI doc specifies direction and screens but not wireframes or exact design tokens/component states. Before building each screen, define navigation, primary actions, loading/error/empty/offline/permission states, form validation, mobile breakpoints, keyboard operation, contrast and reduced-motion behavior. Keep price movement labels understandable and ensure customer-facing current and payable prices are unambiguous.

## 4. P2 — Commercial SaaS readiness or post-pilot, unless brought into scope

- Subscription billing, plan entitlements, trial/upgrade/downgrade, failed subscription payment and tenant suspension.
- Self-service onboarding, multiple outlets, staff invitations and tenant export/deletion workflows at SaaS scale.
- Advanced promotions/coupons, marketing automation and CRM integrations.
- Ingredient-level inventory, recipe costing, purchase orders and supplier management.
- Delivery aggregators, multi-country tax/currency and predictive/ML demand models.
- Full local-server, multi-device offline POS/KDS.

These are intentional later-phase features in the roadmap rather than accidental omissions from the MVP, unless the product owner explicitly changes scope.

## 5. Cross-document consistency issues to resolve

1. `09_API_CONTRACT.md` lists many routes absent from `specs/openapi.yaml`; generated clients/code cannot be based on the OpenAPI file as if complete.
2. The API contract uses a generic `value` for `PERCENT_DELTA`/`FIXED_PRICE`, while the pricing rules use basis points for percentages. Define units and schema per override type.
3. The owner selected a single manager-authorised, non-stacking fixed/percentage discount for MVP. The final database entity/API and tax allocation logic still need exact types, constraints and acceptance tests; remove conditional “only if implemented” wording once those are final.
4. The data model references tax profiles and simple inventory behavior but does not define a complete tax-profile schema or a fully specified stock ledger. Either define these or limit MVP behavior to a reviewed static tax configuration and manual availability statuses.
5. The order state machine is described as “suggested” and includes `PAYMENT_FAILED`, `REFUND_PENDING` and `REFUNDED`, while the text also says payment state must remain separate. Define a canonical order-state enum and a separate payment/refund-state model so financial state is never overloaded into order state.
6. Offline mode is now an explicit owner decision: a registered POS uses the last-synced fixed/base menu price and tax snapshot; repricing, QR checkout and gateway initiation pause. Preserve the sale snapshot on reconnect and route conflicts for review. Invoice policy and maximum queue age remain open.

## 6. Minimum approval gates

Do not enable an item for automatic customer-facing pricing until all are true:

- Base price, owner-approved price floor and applicable tax config are set.
- Demand counting, baseline readiness, evidence thresholds, tier transitions and rounding are approved.
- Manual override precedence, upper/lower limits and expiry behavior are deterministic.
- Quotes are versioned and validated atomically; order price/tax snapshots are immutable.
- Pricing worker is idempotent under retries/concurrency; event audit and pause switch are tested.
- Customer disclosure has been reviewed for the intended market and pilot.
- Boundary tests cover every threshold, tier, floor/cap, veto, base-price edit, override collision, stale window and refund/cancellation case.

Do not enable gateway payment in production until:

- The provider and merchant configuration are selected and sandbox tests pass.
- Server-owned amounts, webhook verification, deduplication and safe out-of-order transitions are implemented.
- Retry, timeout/unknown status, late success, refund, reconciliation and daily ownership are tested.
- No browser redirect alone can mark an order paid, and duplicate callbacks cannot duplicate an order/KDS ticket or financial operation.

Do not claim the MVP is production-ready until tenant-isolation, authorization, audit, backup/restore, outage recovery, actual hardware, responsive accessibility, and pilot success/stop guardrails pass.

## 7. Owner validation questionnaire

The complete decision questionnaire is in [`20_GAP_VALIDATION_QUESTIONNAIRE.md`](20_GAP_VALIDATION_QUESTIONNAIRE.md). It contains 32 coded questions covering pricing semantics, order/payment/KDS state transitions, taxes and discounts, offline operation, hardware, loyalty, staff access, technology choices and pilot gates. Recommended answers are clearly labelled and remain proposals until the owner confirms them.

Use the answer log in that document and then update the decision register and affected specifications. Do not treat an answer in conversation as implemented documentation until it is recorded in the repository and backed by tests where applicable.

## 8. Recommended work sequence after decisions

1. Select the stack and approve architecture decisions.
2. Close pricing semantics and state-transition tables.
3. Close tax/invoice and payment-provider decisions.
4. Finalize relational schema and full OpenAPI contract.
5. Implement auth/tenancy, menu/tax/quote and immutable order snapshots.
6. Implement POS/order state and payment reconciliation.
7. Implement KDS and real-time resync.
8. Implement pricing worker in simulation/shadow mode first; compare decisions without publishing customer-visible changes.
9. Run a stable-price baseline, then a limited low-demand test; enable price increases only after owner/legal review and agreed guardrails.
10. Add loyalty, offline sync, and reporting according to pilot priorities; finish production hardening before commercial SaaS onboarding.
