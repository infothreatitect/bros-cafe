# 20 — Gap Validation Questionnaire and Owner Decisions

**Version:** 1.3-draft  
**Prepared:** 27 October 2026  
**Status:** Q01–Q32 answered by product owner on 27 October 2026. See `21_OWNER_ANSWERS_AND_RESOLVED_RULES.md` for recorded interpretation, open follow-ups and implementation impacts.

## How to use this questionnaire

Answer by question ID, for example `Q01=A, Q02=B`. You may answer only the questions you know now; mark unresolved items `LATER`. For a custom answer, use `CUSTOM: ...`. The product owner should explicitly approve any default before it becomes a committed requirement. Once answers are received, update this file, `17_DECISION_REGISTER.md`, the affected specifications, API schemas, test plan and changelog together.

**Priority labels:** **P0** = decide before implementing/enabling affected core logic; **P1** = decide before pilot/go-live; **P2** = can remain later if explicitly out of MVP scope.

---

## A. Pricing engine — P0

### Q01. What counts as demand for an item?

- **A — Recommended:** Count confirmed, non-void order-line quantities when the order is accepted into the café workflow. Exclude drafts and abandoned checkouts. Reverse demand for cancellations/voids before preparation. Record refunds/late cancellations as audit data; do not rewrite already-closed historical windows.
- B — Count only fulfilled/completed quantities. This is cleaner sales data but may lag current rush demand.
- C — Count when an order is placed, then reverse on any cancellation/refusal/refund using a defined correction window.
- CUSTOM.

### Q02. How should a new item/café establish its baseline?

- **A — Recommended:** Use the median for matching outlet-local weekday/time windows; require four valid comparable windows before automatic pricing. Until then, keep the base/manual price and show `BASELINE_NOT_READY`.
- B — Use same-day rolling history as soon as available (faster activation, noisier signals).
- C — Manager sets a temporary expected-units baseline manually until there is enough history.
- CUSTOM.

### Q03. What evidence is required before raising a price?

- **A — Recommended:** In addition to HIGH >150% of expected rate, require at least 3 eligible units sold in the current 15-minute window and expected demand of at least 2 units/window; otherwise classify as insufficient evidence and hold the tier.
- B — Use only the >150% ratio.
- C — Set per-item/category minimum counts.
- CUSTOM.

### Q04. What is the reference for a manual percentage override?

- **A — Recommended:** The item's current base price, not the current effective/tier price; store the base-price version and calculation reference to prevent compounding.
- B — The current effective price.
- C — Let the manager explicitly choose the reference when creating the override.

### Q05. May manual overrides exceed the automatic ±10% envelope?

- **A — Recommended for MVP:** No; manual overrides stay within the same configured min/max envelope, and the system rejects out-of-range attempts.
- B — Yes, but only an owner can exceed it, with a separately configured hard floor/ceiling and mandatory reason.
- C — Managers can exceed it within a separate manager limit; owner approval required beyond that.
- CUSTOM.

### Q06. What is the priority when price rules overlap?

- **A — Recommended:** (1) unavailable/safety/owner hold veto; (2) owner emergency fixed-price override; (3) active manager fixed-price override; (4) active manager percentage override; (5) scheduled happy-hour/promotion; (6) automatic demand tier; (7) base price. Only one effective pricing instruction wins; overlapping lower-priority rules remain visible in the audit panel but are not stacked. Confirm whether scheduled promotions should rank above manual overrides.
- B — Explicitly stack eligible rules in a defined sequence (more complex and easier to misconfigure).
- C — Reject overlapping rules and require staff to resolve the conflict.
- CUSTOM.

### Q07. Can a committed quote change before it expires?

- **A — Recommended:** A quote is immutable for its five-minute TTL. A new pricing rule does not change it. It may be invalidated only for clearly defined hard vetoes (e.g. item disabled/unavailable, legal/tax configuration corrected, or stock/order limit reached); the customer must see the reason and confirm the replacement price.
- B — Any price/menu change invalidates the quote and requires reconfirmation.
- C — Never invalidate a quote before TTL expiry, even if availability changes; block fulfilment separately.
- CUSTOM.

### Q08. What does the pricing pause switch do?

- **A — Recommended:** Freeze the last committed effective price and stop automatic tier changes. Keep manual overrides subject to their own expiry. On resume, recompute from fresh valid data and move no more than one tier per evaluation.
- B — Immediately return all affected items to base price.
- C — Pause customer-facing price movement but continue calculating recommended tiers in shadow mode.
- CUSTOM.

### Q09. How does the price return toward base after demand normalises?

- **A — Recommended:** Each valid NORMAL window moves one tier toward base; HIGH/LOW moves at most one tier per window. Use a neutral/hysteresis range and cooldown to stop oscillation.
- B — Return directly to base after one NORMAL window.
- C — Hold the current tier until another HIGH/LOW threshold is crossed.
- CUSTOM.

### Q10. How should price rounding work?

- **A — Recommended:** Store money in integer paise; calculate percentage deltas using integer basis points; round half-up to the nearest paise at the defined final calculation step; apply hard price floor/ceiling after calculation and record all inputs. Invoice tax rounding is defined separately by the accountant-approved tax configuration.
- B — Round menu prices to the nearest whole rupee.
- C — Configure rounding per outlet after accountant review.
- CUSTOM.

---

## B. Orders, kitchen and tables — P0/P1

### Q11. When should an unpaid pay-at-counter QR order appear on the KDS?

- **A — Recommended:** After the customer confirms the order, create it as `AWAITING_COUNTER_PAYMENT`; show it on KDS with a clear unpaid status, but let the café configure whether preparation can start before payment. Cashier/manager acceptance is auditable.
- B — Send to KDS only after staff acceptance.
- C — Send to KDS only after payment is recorded.
- CUSTOM.

### Q12. When is an online-paid order eligible for kitchen routing?

- **A — Recommended:** Only after server-verified provider success in the provider's agreed state (captured/paid, or an explicitly approved authorisation-only model). A browser redirect is never proof of payment.
- B — After payment authorisation, even before capture.
- C — Allow kitchen routing while payment is pending, with a clearly defined risk policy.
- CUSTOM.

### Q13. What cancellation/refund scope belongs in the MVP?

- **A — Recommended:** Support whole-order cancellation before kitchen acceptance, manager-controlled cancellation after acceptance, and full refunds through a controlled path. Item-level cancellation/partial refunds are phase 2; provide a manual escalation path and never delete the financial audit trail.
- B — Support line-level cancellation and partial refunds in MVP.
- C — Refunds/cancellations are recorded manually outside the system in MVP.
- CUSTOM.

### Q14. How do separate customer QR submissions relate to one table bill?

- **A — Recommended:** Every submission creates a separate order linked to the table. Shared tab, merge orders and split bills are excluded from MVP.
- B — All submissions at the same table join one open table bill.
- C — Each customer may choose a new order or join the table bill.

### Q15. Can one order use more than one payment tender?

- **A — Recommended:** One settled tender per order in MVP; no split/partial payments. Allow a cashier to record a single cash, card-terminal or UPI external payment, while integrated gateway payments require provider verification.
- B — Allow multiple tenders (e.g. part cash, part UPI) in MVP.
- C — Allow multiple tenders only on POS orders, not QR orders.

### Q16. Which kitchen workflow should be supported first?

- **A — Recommended:** One kitchen station and statuses `NEW → ACCEPTED → PREPARING → READY → SERVED`; allow item-level status only if the pilot requires it. Cancelled tickets are retained and visibly marked.
- B — Multiple stations (barista, bakery, cold kitchen) with item routing in MVP.
- C — Multiple stations plus item-level statuses and manager escalation in MVP.
- CUSTOM: Describe stations/statuses at the pilot café.

---

## C. Payments, taxes and discounts — P0/P1

### Q17. Which online payment provider should be integrated first?

- A — Razorpay.
- B — Cashfree Payments.
- C — PayU.
- **D — Recommended:** First confirm the pilot café's merchant-account eligibility, preferred provider and supported UPI/card/refund flows; keep an adapter interface and choose one provider before implementing the live integration.
- CUSTOM.

### Q18. How should menu prices and GST appear to customers?

- **A — Recommended pending CA approval:** Configure the outlet based on its actual GST treatment; make the amount payable and applicable tax treatment clear before order confirmation; show the tax breakdown on the receipt/invoice. Do not hardcode a universal rate or assume all cafés have identical registration/classification.
- B — Display menu prices tax-inclusive, with tax components shown on the invoice where applicable.
- C — Display menu prices tax-exclusive and add applicable tax before confirmation, only if reviewed and approved for the café and market.
- CUSTOM: Must be confirmed by the café's CA/accountant.

### Q19. Which discounts are in the MVP, and can they stack?

- **A — Recommended:** One simple manager-authorised fixed or percentage discount per item/order; no coupon stacking; store reason/actor; calculate against a documented price reference; never violate the approved floor or tax rules; log reversals on refunds.
- B — Include coupons, happy-hour discounts, loyalty redemption and automatic promotion stacking in MVP.
- C — No discount engine in MVP; use approved price overrides only.
- CUSTOM.

### Q20. What is the offline receipt/invoice policy?

- **A — Recommended:** Do not issue a legally final tax invoice offline unless the CA approves a compliant numbering/tax process. Either queue the sale and issue a clearly labelled provisional receipt, or block the transaction if the café's process requires an immediate final invoice. The owner/CA must select the actual policy.
- B — Use a CA-approved preallocated device/sequence scheme for legally valid offline invoices.
- C — Disable offline sales until online connectivity returns.
- CUSTOM, with CA approval required.

### Q21. What payment settlement and exception handling belongs in MVP?

- **A — Recommended:** Payment attempts have their own state machine; webhook retries are idempotent; unknown/time-out outcomes are reconciled by querying the provider before retrying payment; late success is reconciled without duplicating orders/tickets; full refunds are supported only if the selected provider adapter and approval flow are implemented; chargebacks/disputes are tracked as manual cases.
- B — Require fully automated partial refunds, disputes and settlement matching in MVP.
- C — Limit MVP to successful payments and staff-managed manual exception resolution, while still implementing secure verification and reconciliation for unknown states.
- CUSTOM.

---

## D. Offline behavior and hardware — P0/P1

### Q22. What offline mode is promised for the pilot?

- **A — Recommended:** Offline-lite: a single registered POS device can queue POS/takeaway sales using the last-synced approved menu/price/tax snapshot; QR ordering, automatic repricing and gateway initiation pause. KDS on other devices is not guaranteed during a total WAN outage.
- B — Multi-device offline POS and KDS on the café LAN are mandatory for pilot; design a local server/gateway.
- C — No offline sales; display a clear outage mode and resume online when connectivity returns.

### Q23. What happens to an offline sale if menu, price, tax or permissions changed before sync?

- **A — Recommended:** Preserve the customer's confirmed local price and sale record; never silently rewrite it. Mark the sync conflict, retain the device/user/time snapshot and route price/tax exceptions to a manager. If a legal/tax rule requires a different invoice treatment, hold final invoicing for the approved reconciliation path.
- B — Recalculate every queued order at the latest server price on reconnect.
- C — Reject queued sales that conflict with current server state.
- CUSTOM.

### Q24. What offline queue limits and device security are required?

- **A — Recommended:** Register each offline-enabled device; protect local data using platform-appropriate encryption; set a maximum queue age and visible queue count; require named staff identity/PIN re-authentication for sensitive actions; preserve unsynced data and provide a recovery/export procedure if a device is lost or fails.
- B — Use a shared manager PIN and allow an unlimited offline queue.
- C — Avoid storing customer-identifying data locally; allow only minimal order data and short outage windows.
- CUSTOM: specify the maximum queue age.

### Q25. Which hardware must be supported in the pilot?

- **A — Recommended:** Confirm one target POS computer/tablet/browser, one target kitchen display, and the actual receipt printer/cash drawer before selecting libraries; use a compatibility matrix and test the exact devices.
- B — Support any modern browser/printer without certification testing.
- C — Receipt printer and cash drawer support are mandatory on day one; choose approved models before coding.
- CUSTOM: list device models and connection types.

---

## E. Customer data, loyalty and staff access — P1

### Q26. Which loyalty mechanism should launch first?

- **A — Recommended:** Simple points ledger with configurable earn rule and one basic redemption reward; immutable ledger entries and reversal entries for refunds; no cash value or transferable points in MVP.
- B — Digital stamps (e.g. buy N drinks, get one reward).
- C — Both points and stamps.
- D — CRM profiles only in MVP; introduce loyalty later.

### Q27. How should staff authenticate on a shared POS?

- **A — Recommended:** Individual named accounts with role-based access; fast PIN re-authentication for shift actions where supported; manager re-authentication for overrides/refunds; short idle lock; no shared accounts for audited actions.
- B — Username/password only for every action.
- C — Shared shift PIN for all staff.
- CUSTOM.

### Q28. What customer data-retention and deletion policy is required?

- **A — Recommended:** Keep only data needed for orders, rewards and support; separate marketing consent; support customer-data access/deletion requests subject to legal/accounting retention; retain non-editable financial records as required by applicable law; document processor/vendor access and retention windows before production.
- B — Keep customer profiles indefinitely unless the customer asks for deletion.
- C — No durable customer profile in MVP; guest orders only, with minimal operational records.
- CUSTOM, pending privacy/accounting review.

### Q29. Should item-level ingredient inventory and recipe costing be in the MVP?

- **A — Recommended:** No. MVP supports manual item availability and optional simple quantity counts only; no recipe deduction, supplier purchasing or ingredient costing.
- B — Track ingredients and deduct recipe quantities for every order in MVP.
- C — Ingredient-level inventory is required but recipe costing can wait.

---

## F. Technology and pilot gates — P0/P1/P2

### Q30. What technology stack will you use?

Provide your chosen frontend, backend/runtime, database, hosting, authentication, realtime transport and background-job/worker approach. If undecided:

- **A — Recommended:** Choose a stack you can maintain; require a relational database with transactions, server-side business rules, background jobs/worker scheduling, tenant isolation, signed/session-based authentication, schema migrations, observability and a tested deployment pipeline. Approve exact technologies before scaffolding.
- B — Recommend a stack for me based on low cost and manageable solo development.
- CUSTOM: list planned stack.

### Q31. What are the numerical pilot success and stop criteria?

- **A — Recommended:** Set targets after collecting a stable-price baseline, then pre-register measurable targets for contribution margin, QR completion, order accuracy, payment reconciliation, complaints/refunds and price-change frequency. Establish stop conditions for billing mismatch, duplicate charges/orders, customer harm or price-rule violations.
- B — Set fixed numerical targets now before baseline data exists.
- C — Run a usability pilot only; don't enable customer-visible increases until the next phase.
- CUSTOM: specify duration, sample size and target values.

### Q32. Which accounting, support and audit procedures are mandatory before pilot?

- **A — Recommended:** Daily sales/payment reconciliation owner; documented cash-drawer open/close and variance notes if cash drawer is used; owner-visible override/refund/audit log; backup/restore drill; escalation contact and incident steps; support access is time-bounded and audited.
- B — Basic sales reports only in MVP; operational controls later.
- C — Define with the pilot café accountant/manager before pilot.

---

## Owner response log — answered 27 October 2026

| Question | Owner answer | Status | Follow-up |
|---|---|---|---|
| Q01–Q10 | A, C, A, A, B, A, A, A, A, A | ANSWERED; see ledger | Baseline switch-over/cooldown and outlet floor/ceiling must be configured and tested. |
| Q11–Q16 | A, A, A, A, B, A | ANSWERED; see ledger | Set unpaid KDS preparation policy and mixed-tender reversal rules. |
| Q17–Q21 | D, A, A, A, A | ANSWERED; provider/tax/invoice sub-decisions remain OPEN | Choose gateway; obtain CA tax and offline invoicing approval. |
| Q22–Q25 | A, CUSTOM (fixed/base menu price offline), A, B | ANSWERED; hardware support risk OPEN | Set queue limits; clarify whether base price is the intended static offline price; test actual hardware. |
| Q26–Q29 | A, A, A, A | ANSWERED; configuration details OPEN | Set loyalty values and retention periods. |
| Q30–Q32 | A, A, A | ANSWERED; stack and numeric pilot gates OPEN | Choose exact stack; set pilot targets after baseline. |

Full question-by-question response mapping and exact recorded rules: `21_OWNER_ANSWERS_AND_RESOLVED_RULES.md`.

## Completion rule

A question is recorded as answered when the owner selects an option/custom rule. It is implementation-complete only when the downstream documents/tests are updated and any explicitly identified sub-decision or professional approval is closed. A selected option such as Q17=D or Q20=A can answer the process question while leaving provider/accountant details open. For legal/tax/accounting decisions, an owner selection does not replace professional approval.
