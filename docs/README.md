# Café Management Suite — Development Documentation Pack

**Version:** 1.3-draft (Q01–Q32 answered and module decisions propagated)  
**Prepared:** 27 October 2026  
**Status:** Requirements baseline for developer review; not an authorization to begin implementation.

This package is a stack-agnostic product and technical specification for a café operating system with a transparent, bounded, demand-based menu pricing engine. It records the decisions already made, proposes safe defaults where the user has not yet decided, and flags decisions that must be resolved before coding or pilot launch.

## Product direction confirmed by the owner

- Start with one real café pilot, with a data model designed to become a multi-café SaaS.
- First customer segment: independent cafés and coffee shops.
- Demand model: item sales velocity vs. time-of-day baseline, plus manager-triggered rush mode.
- Automatic changes: 5% steps, with an automatic envelope of +10% / −10% relative to the item's base price.
- Customer-facing menu shows live prices, with a temporary price quote/cart lock.
- Manual controls: percentage and fixed price, expiring overrides, permissions, and audit history.
- MVP: integrated POS/billing, KDS, QR ordering, basic CRM/loyalty, and the pricing engine.
- QR ordering supports pay-at-counter and online gateway payments in the initial pilot.
- Market: India first.
- Pilot owner has access to a café.
- Order channels: dine-in QR, POS/counter, and takeaway.
- Offline-capable POS is required; offline sales use fixed/base menu prices from the last-synced menu, not the last dynamic tier price.
- Hardware is not yet known; browser-compatible approach first.
- Offline and online gateway payment handling are both in the initial pilot requirements.
- Pricing evaluation defaults: every 15 minutes; high if actual sales velocity >150% of expected and at least 3 eligible units were sold with expected volume >=2 units/window; low if <50% subject to data/floor guards. New items can use a manager-entered temporary expected-units baseline until sufficient history exists.
- Active manual override takes priority; automatic pricing resumes after expiry.
- Guest checkout with optional phone-verified loyalty, opt-in marketing.
- SaaS commercial pricing will be decided after pilot validation.

## Read documents in this order

1. `docs/01_PRODUCT_VALIDATION.md` — business hypothesis, differentiation, risks and experiment design.
2. `docs/02_PRODUCT_REQUIREMENTS.md` — product requirements and success criteria.
3. `docs/03_SCOPE_AND_ROADMAP.md` — MVP boundary and phased release plan.
4. `docs/04_PRICING_ENGINE.md` — critical price calculation and state transitions.
5. `docs/05_ORDER_POS_KDS_QR.md` — order lifecycle and operations.
6. `docs/06_PAYMENTS_BILLING_TAX.md` — counter and gateway payment rules, tax configuration.
7. `docs/07_ARCHITECTURE.md` — reference architecture, tenancy, real-time and offline constraints.
8. `docs/08_DATA_MODEL.md` — entities, relationships, data ownership.
9. `docs/09_API_CONTRACT.md` — endpoints, payload behavior and invariants.
10. `docs/10_ROLES_SECURITY_PRIVACY.md` — authorization, secrets, privacy and audit controls.
11. `docs/11_UI_UX_SPEC.md` — futuristic staff UI and simpler customer experience.
12. `docs/12_CRM_LOYALTY.md` — guest profiles, opt-in loyalty, consent.
13. `docs/13_TEST_PLAN.md` — acceptance tests and release gates.
14. `docs/14_DEPLOYMENT_OPERATIONS.md` — environments, observability, backup and incident procedures.
15. `docs/15_PILOT_SCORECARD.md` — experiment methodology and metrics.
16. `docs/16_DEVELOPMENT_BACKLOG.md` — implementation epics and acceptance criteria.
17. `docs/17_DECISION_REGISTER.md` — unresolved decisions and assumptions.
18. `docs/18_REFERENCES_AND_COMPLIANCE_NOTES.md` — official references reviewed for this draft.
19. `docs/19_GAP_ANALYSIS_AND_IMPLEMENTATION_GATES.md` — post-generation audit, unresolved logic gaps and go-live gates.
20. `docs/20_GAP_VALIDATION_QUESTIONNAIRE.md` — 32-question gap questionnaire with owner responses recorded.
21. `docs/21_OWNER_ANSWERS_AND_RESOLVED_RULES.md` — canonical Q01–Q32 answer mapping, confirmed rules and remaining sub-decisions.
22. `specs/openapi.yaml` — initial machine-readable API contract skeleton for the core endpoints; still incomplete.

## Source-of-truth policy

- `17_DECISION_REGISTER.md` controls anything not yet confirmed.
- Owner-confirmed selections in this README are decisions; examples and thresholds marked **proposed** are not yet business commitments.
- The API contract and data model are implementation contracts, but developers may propose revisions before coding. Record changes in a decision log.
- Do not silently relax price limits, payment verification, tenant isolation, order price snapshots, or security requirements.

## Important architecture constraint

An offline POS cannot perform a server-authoritative price quote or gateway payment while the internet/server is unreachable. The MVP fallback is: local POS-only queue using last-synced approved prices; automatic repricing and online checkout pause; queued orders synchronize with idempotency controls after reconnection. Multi-device offline KDS/order routing needs a local café server/gateway or a separate local-network architecture decision. Do not claim full multi-device offline capability until it has been designed and tested.

## Scope disclaimer

Owner responses to Q01–Q32 are recorded in `docs/21_OWNER_ANSWERS_AND_RESOLVED_RULES.md`; the questionnaire and decision register are updated. Some implementation-specific and professional approval gates remain open and are explicitly listed in the ledger and decision register.

This pack is a development specification, not legal, tax, accounting, cybersecurity-audit, or payment-provider advice. Validate GST setup, compliant invoice numbering, privacy notice/consent, and the customer-facing dynamic-pricing approach with qualified professionals before live launch. Payment-provider credentials are intentionally not included.


## Q01–Q32 decision update (v1.3-draft)

The owner answered all 32 gap questions. Important confirmed changes include: multiple tenders per order in MVP; points-based loyalty; owner-only emergency price exceptions under absolute floor/ceiling; and fixed/base pricing for offline POS orders. Gateway provider, CA-approved tax/invoice policies, exact stack, offline queue limits, loyalty values, and numerical pilot thresholds remain open. See `docs/21_OWNER_ANSWERS_AND_RESOLVED_RULES.md`.
