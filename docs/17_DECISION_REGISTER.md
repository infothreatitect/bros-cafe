# 17 — Decision Register and Open Items

**Updated:** 15 December 2026 — Q01–Q32 and follow-up scope/setup answers recorded (v1.4-draft).

This register prevents assumptions from becoming accidental product requirements. Status: `CONFIRMED` means the owner selected it; `PROPOSED` means recommendation only; `OPEN` must be decided before the affected feature is built or launched.

## Confirmed by owner

| ID | Decision | Status |
|---|---|---|
| D-001 | Pilot first, then multi-café SaaS architecture | CONFIRMED |
| D-002 | First segment: independent cafés / coffee shops | CONFIRMED |
| D-003 | Demand: sales velocity + time baseline + staff rush control | CONFIRMED |
| D-004 | Automatic step 5%, cap +10% / -10% from base | CONFIRMED |
| D-005 | Customer-facing live prices and temporary cart price lock | CONFIRMED |
| D-006 | Manual percentage and fixed-price overrides; expiry/audit | CONFIRMED |
| D-007 | Integrated MVP: POS, KDS, QR, basic CRM/loyalty | CONFIRMED |
| D-008 | Dine-in QR, POS/counter and takeaway | CONFIRMED |
| D-009 | India first | CONFIRMED |
| D-010 | Owner has access to a real pilot café | CONFIRMED |
| D-011 | Offline-capable POS required | CONFIRMED; scope needs definition |
| D-012 | Browser-compatible hardware first; inventory hardware unknown | CONFIRMED |
| D-013 | Online gateway integrated in initial pilot and counter payments supported | CONFIRMED |
| D-014 | Pricing evaluation every 15 minutes; HIGH >150% expected; LOW <50% expected | CONFIRMED as starting thresholds |
| D-015 | Active manual override takes priority; automatic pricing resumes after expiry | CONFIRMED |
| D-016 | Optional verified loyalty; guest checkout; marketing opt-in separate | CONFIRMED |
| D-017 | Monetisation/pricing decided after pilot | CONFIRMED |

## Proposed defaults to approve/tune

| ID | Proposed default | Why |
|---|---|---|
| P-001 | Five-minute price quote/cart lock | CONFIRMED via Q07=A: immutable until expiry except defined hard vetoes; test with actual customers. |
| P-002 | Four valid comparable historical windows to switch from manager-entered temporary baseline to historical baseline | Q02=C confirms manual temporary expected-units baseline while history is insufficient; exact transition is proposed and must be tested. |
| P-003 | Minimum three sold units and expected rate of at least two units/window before a HIGH price increase | CONFIRMED via Q03=A as MVP threshold; may be tuned only through recorded change control. |
| P-004 | HIGH/LOW moves one 5% tier per completed window; NORMAL moves one tier toward base | CONFIRMED via Q09=A; cooldown duration still needs configuration. |
| P-005 | Automatic pricing disabled until base, floor and reliable baseline are configured | Safety by default. |
| P-006 | MVP offline-lite: local POS queue only; offline POS uses fixed/base menu price, no server-dependent repricing, QR checkout or gateway initiation offline | CONFIRMED via Q22=A and custom Q23; cross-device KDS not guaranteed. |
| P-007 | MVP does not support shared table tabs, merged orders, split bills, recipe inventory or delivery aggregators; split payment tenders are supported | Keeps scope manageable; split bills and split tenders are distinct features. |
| P-008 | Customer-facing menu price is item menu price and taxes are shown according to professionally approved outlet config; no hidden mandatory surcharges | Transparency and compliance risk reduction. |

## Must resolve before coding the affected feature

| ID | Open decision | Recommended next action |
|---|---|---|
| O-001 | Exact frontend framework, backend runtime, database, hosting and auth provider | PARTIALLY RESOLVED by follow-up: Vite frontend, Firebase Auth Emulator Suite for local named email/password sign-in, and Neon PostgreSQL. Exact backend runtime/hosting and production auth connection remain to be confirmed before deployment. Keep the architecture modular and server-authoritative. |
| O-002 | Which gateway (merchant-approved provider) | OPEN P0 per Q17=D: verify merchant eligibility and café preference, then choose one provider after checking UPI/cards, refunds, webhooks, settlement reporting and sandbox. Adapter boundary is required. |
| O-003 | Offline promise: single POS local queue vs true multi-device LAN POS/KDS | RESOLVED: offline-lite is confirmed; one registered POS device queues sales at fixed/base price; multi-device KDS is not guaranteed during outage. Full LAN mode is out of MVP. |
| O-004 | Invoice numbering and receipt behavior during outage | OPEN P0: CA must approve provisional receipt vs. blocking offline sales or another compliant numbering method before offline sales are enabled. |
| O-005 | Tax classification/rate/registration and displayed menu/tax treatment | OPEN P0/P1: CA confirms actual café configuration and customer-facing treatment. Do not hardcode generic values. |
| O-006 | Customer-facing wording/explanation for dynamic pricing, particularly high-demand increases | Test with customers and obtain legal review before live increase experiment. |
| O-007 | Source of item cost and price floor/ceiling | OPEN P0: owner/CA defines cost source and absolute floor/ceiling; configure values and owner emergency permission before automatic discount/override activation. |
| O-008 | Quote expiry exact value | RESOLVED: five-minute immutable quote (Q07=A), except defined hard veto affecting quoted contents. |
| O-009 | Minimum baseline data and estimator | Manager-entered provisional expected-units baseline until sufficient history; four valid comparable windows is the proposed switch-over threshold to historical median, to validate in pilot (Q02=C). |
| O-010 | Receipt printer/cash drawer/barcode hardware and browser support | Owner prefers broad modern browser/printer compatibility without certification; treat as a goal, not guarantee. Actual hardware validation remains P1 because direct printer/drawer support varies. |
| O-011 | Does the table use separate orders or a shared bill? | RESOLVED: separate order per QR submission linked to table; no shared tab/merge/split bills in MVP (Q14=A). |
| O-012 | Kitchen preparation statuses/stations and when KDS receives unpaid counter orders | RESOLVED baseline: one station and canonical status path from Q16=A; unpaid QR order shows on KDS with unpaid badge, while prep-before-payment is outlet-configurable and defaults off pending owner setting (Q11=A). |
| O-013 | Loyalty mechanics: stamps or points, reward thresholds and expiry | RESOLVED: points-only ledger and one basic reward (Q26=A). Earn rate, redemption threshold/value, eligible spend and expiry remain open. |
| O-014 | Pilot length, sample size and numeric commercial guardrails | RESOLVED approach: collect stable-price baseline, then preregister targets and stop conditions (Q31=A). Numeric targets/duration remain open before live increase experiment. |
| O-015 | Subscription model/plan pricing | Intentionally postpone until pilot willingness-to-pay evidence exists. |
| O-016 | Staff account login/PIN vs password, session timeout and shared POS policy | RESOLVED policy: named user accounts, quick PIN re-auth where supported, manager re-auth for overrides/refunds, short idle lock, no shared identities for audited actions (Q27=A). Exact stack/provider and timeout remain config choices. |
| O-017 | Data retention, support access and customer deletion process | RESOLVED policy: minimise data, separate marketing consent, support access/deletion subject to legal/accounting retention, time-bound audited support. Concrete retention windows and deletion SLA remain open (Q28=A). |

## Change control

Every change to a confirmed decision must record: decision ID, new value, reason, impact on UX/architecture/data/tests, owner and date. Update affected docs and test cases before implementation merges.


## Owner-confirmed gap decisions (Q01–Q32, received 2026-10-27)

| Decision IDs | Owner-confirmed requirement | Status / open implementation detail |
|---|---|---|
| D-018 / Q01 | Demand counts confirmed non-void line quantities at workflow acceptance; drafts/abandoned carts excluded; pre-preparation cancellations/voids reverse demand; late events retained for audit. | CONFIRMED |
| D-019 / Q02 | Manager may set a temporary expected-units baseline until enough historical data exists. | CONFIRMED; historical switch-over rule proposed at four comparable windows. |
| D-020 / Q03 | HIGH requires >150% expected, at least 3 eligible units in a 15-minute window, and expected rate >=2 units/window. | CONFIRMED |
| D-021 / Q04 | Percentage override uses base price, not dynamic effective price. | CONFIRMED |
| D-022 / Q05 | Owner may exceed the automatic ±10% envelope only within separate hard floor/ceiling, with mandatory reason and high-severity audit; managers cannot. | CONFIRMED; actual floor/ceiling values and cost source open. |
| D-023 / Q06 | Rule precedence: safety/unavailable/legal/owner hold; owner emergency fixed price; manager fixed price; manager percentage; scheduled promotion; automatic tier; base. Rules do not stack. | CONFIRMED |
| D-024 / Q07 | Five-minute quote is immutable except defined hard veto; changed quote requires explanation and customer confirmation. | CONFIRMED |
| D-025 / Q08 | Pricing pause freezes last committed online effective price; on resume recompute with fresh data, at most one tier/evaluation. | CONFIRMED |
| D-026 / Q09 | HIGH/LOW moves at most one tier/window; NORMAL moves one tier toward base; hysteresis/cooldown prevents oscillation. | CONFIRMED; cooldown parameter open. |
| D-027 / Q10 | Currency stored in paise; basis-point calculation; half-up paise rounding; apply limits after calculation; tax rounding requires CA-approved config. | CONFIRMED with tax approval gate. |
| D-028 / Q11 | Unpaid QR pay-at-counter order appears on KDS in `AWAITING_COUNTER_PAYMENT`; prep-before-payment is outlet-configurable and audited. | CONFIRMED; safe default is prep disabled until policy permits. |
| D-029 / Q12 | Online orders reach kitchen only after server-verified provider success, normally captured/paid. | CONFIRMED; provider state mapping pending Q17. |
| D-030 / Q13 | Whole-order pre-acceptance cancellation, manager-controlled post-acceptance cancellation, controlled full refunds; line refunds/partial refunds phase 2 unless operationally required. | CONFIRMED |
| D-031 / Q14 | Each QR submission is a separate order linked to the table; shared tabs/merge/split bills are excluded from MVP. | CONFIRMED |
| D-032 / Q15 | Multi-tender/split tender is supported in MVP. Each tender is independently recorded; settled tender allocations cannot exceed balance and gateway tenders require verification. | CONFIRMED; refunds across mixed tenders require defined allocation/SOP. |
| D-033 / Q16 | One kitchen station in MVP with `NEW → ACCEPTED → PREPARING → READY → SERVED/HANDED_OFF`; cancelled tickets retained and visible. | CONFIRMED |
| D-034 / Q17 | Provider adapter required; select a live provider only after merchant eligibility/preference and payment/refund/reporting support are verified. | Process confirmed; provider selection OPEN P0. |
| D-035 / Q18 | Outlet-specific CA-approved GST/tax config; clear payable amount before confirmation and tax breakdown on invoice/receipt. | Requirement confirmed; CA approval OPEN P0/P1. |
| D-036 / Q19 | One manager-authorised fixed or percentage discount per item/order; no coupon stacking; reason/actor logged; floor/tax rules apply. | CONFIRMED; order-discount allocation and loyalty interaction need tests. |
| D-037 / Q20 | No legally final offline tax invoice without CA-approved process; provisional receipt or blocking sales according to approved café policy. | Safety rule confirmed; actual policy OPEN P0. |
| D-038 / Q21 | Independent payment state machine, idempotent webhooks, provider reconciliation for unknown outcomes, safe late-success handling, controlled full refunds, disputes manually tracked. | CONFIRMED; provider specifics await Q17. |
| D-039 / Q22 | Offline-lite: one registered POS queues POS/takeaway orders; QR, repricing and gateway initiation pause; no guaranteed multi-device KDS. | CONFIRMED |
| D-040 / Q23 | Offline sales use fixed/base menu prices from the last-synced base menu, not the last dynamic tier price; retain the actual sold snapshot and never silently reprice on sync. | CONFIRMED custom interpretation; separate offline-specific price list remains a clarification only if base price was not intended. |
| D-041 / Q24 | Registered offline devices, local data protection, visible queue age/count, staff re-auth for sensitive actions, loss/recovery path. | CONFIRMED; max age/capacity open. |
| D-042 / Q25 | Broad modern-browser/printer compatibility target without certification prerequisite. | OWNER-SELECTED, HIGH RISK: unsupported printer interfaces cannot be guaranteed; document best-effort scope and test pilot hardware. |
| D-043 / Q26 | Points-based loyalty only; immutable earn/redeem/reversal ledger; one reward; no cash value or transfers. | CONFIRMED; earn/redeem/expiry parameters open P1. |
| D-044 / Q27 | Named staff users, roles, quick PIN re-auth where appropriate, manager auth for overrides/refunds, short idle lock; no shared accounts for audited actions. | CONFIRMED; exact identity/session implementation depends on stack. |
| D-045 / Q28 | Minimise customer data; separate marketing consent; support access/deletion subject to legal/accounting retention; keep required financial records. | CONFIRMED; concrete retention windows open P1. |
| D-046 / Q29 | No recipe costing/supplier purchase/ingredient deduction in MVP; manual availability and optional simple quantity counts only. | CONFIRMED |
| D-047 / Q30 | Architecture must support relational transactions, server-side logic, workers, tenant isolation, authentication, migrations, observability and tested deploy pipeline. | CONFIRMED principles; Vite, local Auth emulator and Neon are confirmed; backend runtime and hosting remain open. |
| D-048 / Q31 | Stable-price baseline first; pre-register measurable pilot targets; stop on billing mismatch, duplicate charge/order, customer harm or rule violation. | CONFIRMED approach; numeric thresholds/duration OPEN P1. |
| D-049 / Q32 | Daily reconciliation owner, cash variance process, audit visibility, backup/restore drill, incident escalation, time-limited audited support access. | CONFIRMED; assign personnel and run drills before pilot. |

## Gap validation questionnaire (v1.3-draft; responses recorded)

All Q01–Q32 responses are recorded in `20_GAP_VALIDATION_QUESTIONNAIRE.md`. The table tracks remaining configuration values, professional approvals and implementation details that are still open.

| Question IDs | Area | Status | Affected documents |
|---|---|---|---|
| Q01–Q10 | Pricing calculation, baseline, thresholds, overrides, quotes, pause/resume, rounding | ANSWERED; some configuration values open | 04, 08, 09, 13 |
| Q11–Q16 | Order, kitchen, QR table, cancellation and multi-tender behavior | ANSWERED; mixed-tender refund policy follow-up | 05, 08, 09, 13 |
| Q17–Q21 | Gateway, taxes, discounts, offline invoicing and exception handling | ANSWERED; provider/CA decisions remain open | 06, 08, 09, 13 |
| Q22–Q25 | Offline contract, fixed base price, device security and hardware | ANSWERED; queue and hardware risks remain | 07, 08, 10, 14 |
| Q26–Q29 | Loyalty, staff authentication, customer data retention and inventory scope | ANSWERED; configuration values remain | 08, 10, 12 |
| Q30–Q32 | Technology stack, pilot gates, accounting and operational controls | ANSWERED; Vite, local Auth emulator and Neon are confirmed; remaining stack details and pilot thresholds remain open | 07, 13, 14, 15 |

## Follow-up owner answers (2026-12-15)

| Decision ID | Owner answer | Status / implementation detail |
|---|---|---|
| D-050 | Phase 1 is foundation and staff shell only. Menu and POS follow in Phase 2; KDS follows those. | CONFIRMED. Local development setup is called the **Setup phase** and is distinct from roadmap Phase 0, business readiness. |
| D-051 | Three delivery tiers: Tier 1 opening-day staff login/roles, marked menu/add-ons, server-priced POS, KDS, counter cash/UPI recording and daily sales summary; Tier 2 QR table ordering/pay-at-counter and verified Razorpay on-screen UPI QR, cut first if late; Tier 3 watch-only pricing, loyalty, offline POS and advanced reports after opening. | CONFIRMED. These are not backlog P0/P1/P2 labels. See `docs/03_SCOPE_AND_ROADMAP.md` for phase sequencing. |
| D-052 | Use Vite. | CONFIRMED for the frontend; do not infer that this resolves backend runtime or production hosting. |
| D-053 | Staff use named email/password sign-in on the Firebase Auth Emulator; public sign-up is disabled. | CONFIRMED for local development. No platform operator role in the pilot. Pilot roles are Business owner, Outlet manager, Cashier and Kitchen staff. |
| D-054 | Use the owner/migration login only for schema migrations and a separate least-privilege runtime database login. | CONFIRMED. Runtime application credentials must not have migration/owner privileges. |
| D-055 | Integration tests use a separate Neon test branch or database. Keep one business and one outlet, and retain both IDs in every table. | CONFIRMED. Recommended setup: create a `bros-cafe-test` branch in the existing Neon project, based on the development branch, before the first database-backed staff slice or integration test. Use its separate connection string only as local `TEST_DATABASE_URL`/Codespaces secret; do not commit it or use production data. No new Neon project is needed. |
| D-056 | Canonical routes confirmed by owner: `POST /orders/{orderId}/tenders` and `POST /offline/sync`. | CONFIRMED. The route proposals below resolve the remaining conflicts and require owner approval before becoming the API contract. |

### Remaining canonical route proposals — approval required

All paths are under `/api/v1`.

| Operation | Proposed canonical route | Conflicting route / note |
|---|---|---|
| Read outlet menu | `GET /outlets/{outletId}/menu` | Replaces the competing `/public/menu` path. Any guest request must be bound to a valid QR token that resolves to the same outlet; a client-supplied outlet ID alone is not authorization. |
| Create menu item | `POST /outlets/{outletId}/menu/items` | Replaces `/admin/menu/items`. |
| Update menu item | `PATCH /outlets/{outletId}/menu/items/{itemId}` | Replaces `/admin/menu/items/{itemId}`. |
| Record an order tender | `POST /orders/{orderId}/tenders` | Replaces `/pos/orders/{orderId}/tenders`; confirmed above. |
| Synchronize offline operations | `POST /offline/sync` | Replaces `/pos/sync/batch`; confirmed above. |

The route list is a proposal, not implementation authorization. Obtain owner approval before updating the canonical API contract or building these endpoints.

Answers to Q01–Q32 must be reconciled with existing open items O-001 through O-017; do not create competing decisions where an existing ID already covers the same topic. After validation, replace generic `OPEN` entries with owner decisions, add any new decision IDs required, and update acceptance tests.
