# 21 — Owner Answers and Resolved Rules

**Version:** 1.3-draft  
**Answer date:** 27 October 2026  
**Status:** Answers recorded; implementation details and professional approvals remain where explicitly listed as open.

This document translates the product owner's Q01–Q32 selections into implementation-facing rules. It is the recorded interpretation of the answers; use `17_DECISION_REGISTER.md` for the decision index and the relevant module specifications for normative module details. A chosen questionnaire option does not imply that a provider, tax position, legal approval, hardware model, or numerical threshold has been independently verified.

## A. Pricing engine — Q01–Q10

| ID | Owner answer | Recorded rule | Remaining detail / gate |
|---|---|---|---|
| Q01 | A | Demand counts confirmed, non-void line quantities when an order is accepted into the café workflow. Exclude draft/abandoned carts. Reverse quantities cancelled/voided before preparation. Record late cancellation/refund events for audit without rewriting closed historical windows. | Tests must establish exactly which order transition is “accepted into the café workflow.” |
| Q02 | C | Manager may set a temporary expected-units baseline for a new item/outlet until sufficient comparable history exists. Store baseline source, creator, version, validity period and reason. | Use four valid comparable weekday/time windows as the proposed switch-over minimum; final estimator/switch-over behavior must be tested against pilot data. A manual baseline does not bypass evidence thresholds or price limits. |
| Q03 | A | HIGH requires actual/expected >1.50, at least 3 eligible units in the completed 15-minute window, and expected volume at least 2 units/window. Otherwise hold the current tier for insufficient evidence. LOW requires <0.50 and must also satisfy baseline/data-quality and floor guards. | Configurable per item/category can be considered after the pilot; these are MVP defaults. |
| Q04 | A | Percentage overrides calculate from the current base price, never the last dynamic/override price. Store the base-price version and calculation reference. | No open business choice. |
| Q05 | B | Owner alone may authorize an exception outside the automatic ±10% envelope, but only within separately configured absolute floor and ceiling and with a mandatory reason and high-severity audit event. Managers cannot use this exception. | Owner hard floor/ceiling and permission name must be configured per outlet. Legal/tax/safety constraints cannot be bypassed. |
| Q06 | A | Precedence (highest first): unavailable/safety/legal/owner-hold veto; owner emergency fixed-price override; manager fixed-price override; manager percentage override; scheduled happy-hour/promotion; automatic demand tier; base price. Only one pricing instruction wins; do not stack price instructions. | Make the distinction between a manual menu-price override and a checkout discount explicit in UI and API. |
| Q07 | A | Quote is immutable for its five-minute TTL. Pricing changes do not silently mutate an issued quote. It may be invalidated by a defined hard veto (e.g. item unavailable/disabled, approved legal/tax configuration correction or enforceable order/stock limit); show the reason and require confirmation of replacement price. | Invalidation should apply only when the veto affects an item/configuration in the quote, not an unrelated menu item. |
| Q08 | A | Pricing pause freezes the last committed online effective price and stops automatic tier changes. Existing time-limited overrides keep their own expiry. On resume, recompute from fresh valid data and move no more than one tier per evaluation. | Pause scope (item/category/outlet) must be explicit in configuration. Offline fallback is governed separately by Q23. |
| Q09 | A | HIGH/LOW moves no more than one tier per completed window; NORMAL moves one tier toward base. Use neutral/hysteresis and cooldown behavior to prevent oscillation. Tiers derive from base, not prior price. | Exact cooldown duration must be configurable and settled before production activation; initial evaluation interval is 15 minutes. |
| Q10 | A | Store money in integer paise; calculate percentage deltas using integer basis points; half-up round to paise at the defined final price calculation step; apply hard floor/ceiling and log inputs. Tax/invoice rounding follows CA-approved outlet configuration. | Tax rounding method and configuration require CA approval. |

## B. Orders, kitchen and tables — Q11–Q16

| ID | Owner answer | Recorded rule | Remaining detail / gate |
|---|---|---|---|
| Q11 | A | Confirmed pay-at-counter QR orders are created with `AWAITING_COUNTER_PAYMENT` and may appear on KDS with a clearly visible unpaid state. Outlet configuration controls whether kitchen work may begin before payment; safe default is not to start preparation before authorised acceptance/payment policy permits it. | Set and test the outlet default before pilot. Cashier/manager acceptance must be audited. |
| Q12 | A | Online orders are eligible for kitchen routing only after the server verifies the provider's approved success state (normally captured/paid). Browser redirect alone is never proof of payment. | Selected provider's exact payment state mapping must be documented. |
| Q13 | A | MVP supports whole-order cancellation before kitchen acceptance, manager-controlled cancellation after acceptance, and controlled full refunds. Item-level cancellation and partial refunds are phase 2 unless required by provider/accounting/legal operation; retain all financial audit events. | Provider capabilities and post-preparation exceptions need SOPs. |
| Q14 | A | Each customer QR submission creates a separate order linked to the table. Shared tabs, merged orders and split bills are excluded from MVP. | No open choice. |
| Q15 | B | Multiple tenders per order are supported in MVP, including split amounts such as cash plus UPI/card. Each tender is a separate immutable allocation/attempt; settled amount must not exceed the order balance; an order is fully settled only when valid settled tenders sum to the amount due. Gateway tenders require server verification. | Define refund allocation to original tenders and exact handling of pending/failed mixed tenders before live payments; see decision register. |
| Q16 | A | MVP has one kitchen station with `NEW → ACCEPTED → PREPARING → READY → SERVED/HANDED_OFF`; retain cancelled tickets as visibly cancelled. Item-level status is optional only if the pilot requires it. | Confirm exact terminal status labels and whether item-level states are needed for this café. |

## C. Payments, tax and discounts — Q17–Q21

| ID | Owner answer | Recorded rule | Remaining detail / gate |
|---|---|---|---|
| Q17 | D | Keep a payment-provider adapter boundary. Before selecting the live provider, confirm merchant account eligibility, café preference, UPI/card support, refunds, settlement reporting, webhook and sandbox support. | **OPEN P0:** choose one provider after merchant confirmation; do not implement live gateway credentials before this. |
| Q18 | A | Configure the outlet's actual tax treatment only after CA/accountant confirmation. Before order confirmation, clearly display the payable total and tax treatment; show the applicable tax breakdown on receipt/invoice. Do not hardcode one universal GST rate. | **OPEN P0/P1:** outlet GST classification, registration and rates require accountant approval. |
| Q19 | A | MVP supports one manager-authorised fixed or percentage discount per item/order; no coupon/discount stacking. Record actor and reason, apply against the documented effective pre-tax menu amount, recompute tax as required by the approved configuration, enforce price floor/margin policy and record reversal events. | Exact order-level discount allocation across multiple lines and interaction with loyalty redemption must be fixed in discount implementation tests. |
| Q20 | A | Do not issue a legally final tax invoice offline unless the CA approves the numbering/tax method. Support a provisional/offline receipt or block sale where the approved café process requires it. | **OPEN P0:** CA/owner must choose the actual offline invoice policy before enabling offline sales. |
| Q21 | A | Use a separate payment state machine; idempotent webhook processing; reconcile unknown/time-out outcomes with provider before retry; handle late success without duplicate orders/KDS tickets; support full refunds only through implemented provider/approval path; track disputes/chargebacks as manual cases. | Provider-specific retry, capture and refund behavior is still open until Q17 is closed. |

## D. Offline operation and hardware — Q22–Q25

| ID | Owner answer | Recorded rule | Remaining detail / gate |
|---|---|---|---|
| Q22 | A | MVP is offline-lite: one registered POS device queues POS/takeaway sales; QR checkout, automatic repricing and initiating gateway payments pause; live cross-device KDS is not guaranteed during total WAN outage. | Exact offline queue age and capacity still need configuration. |
| Q23 | CUSTOM | **When offline, menu prices revert to the fixed/base menu price, not the last dynamic tier price.** The POS uses its last-synced base menu price and last-synced tax/config snapshot, labels the transaction offline, and stores the price/menu/tax versions and device/user/time. On reconnect, never silently rewrite the confirmed offline sale; preserve the sold price and flag price/tax/version conflicts for manager and accountant-reviewed reconciliation. | “Fixed menu price” is interpreted as the item's configured base price. If the owner intended a different static price list, create an explicit `offline_base_price` field/config before coding. Offline final invoice treatment remains subject to Q20. |
| Q24 | A | Register each offline-enabled device; use platform-appropriate local data protection; show queue count and age; require named staff identity/PIN re-authentication for sensitive actions; preserve unsynced records and provide a recovery/export process for lost/failing device. | Maximum queue age/limit must be selected before pilot. Avoid storing customer PII locally unless operationally necessary. |
| Q25 | B | Product goal is broad compatibility with modern browsers/printers without requiring certified hardware models up front. | **HIGH RISK / P1:** web printing APIs, ESC/POS, cutters and cash-drawer kick vary by OS/browser/printer. “Any modern printer” cannot be guaranteed without a compatibility matrix or certified integration. Use browser print as best-effort and document unsupported direct peripherals; test the actual pilot kit before go-live. |

## E. Loyalty, staff access, inventory — Q26–Q29

| ID | Owner answer | Recorded rule | Remaining detail / gate |
|---|---|---|---|
| Q26 | A | Points-based loyalty only in MVP. Use an immutable ledger, configurable earn rule and one basic redemption reward; refunds/cancellations create reversal entries. Points have no cash value and are non-transferable. | **OPEN P1:** choose earn rate, redemption threshold/value, eligible spend basis, expiry policy and loyalty/discount stacking rule. |
| Q27 | A | Individual named staff accounts with roles; fast PIN re-authentication for permitted shift actions; manager re-authentication for overrides/refunds; short idle lock. No shared identities for audited actions. | Authentication provider, PIN storage/rate limits and idle duration must be configured with the chosen stack. |
| Q28 | A | Minimise customer data; keep marketing consent separate; provide access/deletion request handling subject to legal/accounting retention; retain required non-editable financial records; document vendors/processors and retention windows. | **OPEN P1:** set concrete retention periods and deletion SLA with privacy/accounting review. |
| Q29 | A | No recipe deduction, supplier purchasing or ingredient costing in MVP. Support manual item availability and optional simple quantity counts only; do not use stale/unreliable counts to trigger price changes. | Optional quantity counts require their own stock-conflict and oversell policy if enabled. |

## F. Stack, pilot and operations — Q30–Q32

| ID | Owner answer | Recorded rule | Remaining detail / gate |
|---|---|---|---|
| Q30 | A | Choose a stack maintainable by the solo developer; require transactional relational storage, server-side rules, background scheduling, tenant isolation, session/signed authentication, migrations, observability and tested deployment. | **OPEN P0:** exact frontend/backend/database/hosting/auth/realtime/worker technology choices remain unselected. |
| Q31 | A | Collect a stable-price baseline first; then pre-register measurable targets for contribution margin, QR completion, order accuracy, payment reconciliation, complaints/refunds and price-change frequency. Stop the experiment on billing mismatch, duplicate charge/order, customer harm or rule violation. | **OPEN P1:** set numeric thresholds and experiment duration after baseline data exists and before enabling customer-visible dynamic increases. |
| Q32 | A | Before pilot: assign daily sales/payment reconciliation owner; document cash drawer opening/closing and variances if applicable; keep owner-visible override/refund/audit logs; perform backup/restore drill; name escalation contact; document incident steps; make support access time-bounded and audited. | Assign named personnel and run the procedures before go-live. |

## Decisions that remain open even after the questionnaire

1. Select one gateway provider and merchant configuration (Q17).
2. Obtain CA approval for outlet GST/tax profile and offline final-invoice policy (Q18, Q20).
3. Set the configured hard price floor and owner emergency ceiling, plus source/maintenance method for unit cost (Q05 and existing O-007).
4. Decide mixed-tender refund allocation and gateway/external tender reversal SOP (Q15/Q21).
5. Set maximum offline queue age/capacity and decide whether “fixed menu price” means `base_price` or a separate offline-specific static price list (Q23/Q24). Current interpretation is `base_price`.
6. Decide hardware support boundary; broad browser/printer support is an aspiration, not a testable guarantee (Q25).
7. Set points earn/redeem parameters, loyalty stacking, retention periods and numeric pilot targets (Q26/Q28/Q31).
8. Select the exact technology stack (Q30) and complete the full API/OpenAPI contract.

## Change-control rule

If any interpretation in this ledger differs from the owner's intent, amend this document and the affected module spec before implementation. Record the reason and update acceptance tests; never implement an unresolved item by guessing silently.
