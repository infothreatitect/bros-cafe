# 03 — Scope and Release Roadmap

## Phase 0 — Pilot discovery and compliance readiness

- Observe existing café workflows and hardware.
- Confirm menu, modifiers, tax configuration with the café's accountant/CA.
- Choose payment provider and confirm merchant account readiness, supported payment flows, refunds and settlement reconciliation.
- Decide invoice numbering and printer/receipt workflow.
- Decide required offline scope: single-device POS queue or local LAN gateway.
- Define pilot metric period, control items/time windows, and owner-approved pricing experiment.
- Confirm customer-facing price display and wording with an India-qualified legal professional.

**Exit gate:** written workflow map, hardware inventory, signed-off price policy, payment sandbox, and unresolved-decision list with owners.

## Phase 1 — Operational foundation

Included:
- Business/outlet, user login and role permissions.
- Menu categories, items, modifiers, availability and price floor/cost fields.
- Table management and QR token generation.
- POS order creation and billing.
- Order and payment state models.
- Basic order routing/KDS.
- Audit log, server-side price calculation, price snapshots.
- Reliable test environment and database backups.

Not yet enabling automatic price changes for customers; collect data and verify order/billing correctness first.

## Phase 2 — Integrated MVP

Included:
- Dynamic pricing worker and configuration.
- Staff manual price overrides, scheduling, expiry and pause control.
- Customer QR menu with live price display and expiring quote/cart lock.
- Counter-payment workflow and selected online gateway integration.
- KDS routing and live updates.
- Limited offline POS queue and sync behavior as explicitly scoped.
- Basic customer profile, opt-in loyalty, points/stamp ledger.
- Pilot dashboards and price audit history.

## Phase 3 — Controlled pricing pilot

- Automatic pricing initially enabled only for selected items.
- Start with a baseline, then controlled low-demand discounts.
- Enable high-demand increases only after transparent display wording and owner approval.
- Review margin, sales volume, abandonment, complaints, order accuracy, reconciliation and staff burden.

## Phase 4 — Commercial SaaS readiness

- Multi-outlet onboarding and self-service tenant settings.
- Subscription billing/plan enforcement after willingness-to-pay interviews.
- Stronger platform support tools and tenant lifecycle processes.
- Advanced reporting, customer campaigns and more elaborate loyalty.
- Optional ingredient inventory, supplier purchasing, delivery integrations and forecasting only if validated.

## MVP explicitly excludes

- Delivery marketplace integrations.
- Ingredient recipes/food costing automation (initial item cost can be entered manually).
- AI forecasting, weather feeds or predictive demand ML.
- Customer-specific personalised pricing.
- Complex promotions stack or coupon engine beyond basic rules.
- Full offline QR ordering or gateway payment during internet outage.
- Full multi-device offline KDS until local architecture is designed.
- Multi-country taxes and currencies as a launch feature.

## Dependency order

1. Tenant/auth/RBAC → 2. menu/prices/taxes → 3. order state model → 4. POS/QR order submission → 5. payment state model → 6. KDS → 7. demand telemetry → 8. pricing worker → 9. overrides/quote lock → 10. loyalty → 11. offline queue/sync → 12. production hardening.

Dynamic pricing must not be enabled before order snapshots, server-side price calculation, audit logging and tests are complete.
