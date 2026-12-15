# 03 — Scope and Release Roadmap

## Setup phase (local development setup)

This is the local tooling and environment setup, not roadmap Phase 0. Use Vite for the frontend and Firebase Auth Emulator Suite for named staff email/password sign-in. Do not enable public sign-up. Use one business and one outlet for the pilot; retain both `business_id` and `outlet_id` in every application table. Keep the migration/owner database login separate from the least-privilege runtime login.

Before the first database-backed staff slice or integration test, create a separate test branch in the existing Neon project. See `docs/17_DECISION_REGISTER.md` for the exact branch and connection-string setup. Do not use production data for integration tests.

## Phase 0 — Business readiness

- Observe existing café workflows and hardware.
- Confirm menu, modifiers, tax configuration with the café's accountant/CA.
- Confirm payment provider/merchant readiness, refunds and settlement reconciliation.
- Decide compliant invoice numbering and printer/receipt workflow.
- Confirm the pilot metric period and owner-approved stop conditions.
- Review customer-facing wording and legal/compliance questions with qualified professionals.

**Exit gate:** workflow map, hardware inventory, approved tax/invoice process, payment readiness, and unresolved-decision list with owners. This is the roadmap's business-readiness Phase 0, not local setup.

## Phase 1 — Foundation and staff shell

Keep this phase to the foundation and staff shell. The first visible outcome is a real named staff sign-in followed by a role-specific screen, not an empty scaffold or a mock login.

1. **Staff login vertical slice — 2–3 AI-assisted working sessions.** Vite staff shell, Firebase Auth Emulator email/password sign-in, no public sign-up, a server-authorized role/membership lookup, and a distinct landing screen for Business owner, Outlet manager, Cashier, and Kitchen staff. Include the minimum migration and one-business/one-outlet records required to make the flow real.
   - **Needed from the owner:** names, email addresses, and role assignment for the four pilot accounts. Create emulator passwords locally; do not send passwords in chat or commit them.
2. **Tenant and permission foundation — 2–3 sessions.** Enforce role permissions server-side, scope records and requests to the single pilot business/outlet, and ensure both IDs are present in every application table. Add authorization and cross-scope tests. Platform operator access is deferred.
   - **Needed from the owner:** review the permission matrix and confirm which named account is the business owner and which is the outlet manager.
3. **Database operations and audit baseline — 1–2 sessions.** Establish migration-only owner access, a separate least-privilege runtime login, auditable sensitive actions, and repeatable local/emulator integration tests against the separate Neon test branch.
   - **Needed from the owner:** create the Neon test branch and provide its connection string only through the local secret/environment mechanism; never paste it into chat or source control. Review the initial audit events.

**Phase 1 exit gate:** staff can sign in locally, see only their role-appropriate shell, and cannot access another role's or outlet's protected operations. No menu, POS, or KDS feature is included in this phase.

## Phase 2 — Menu and POS

- Menu categories/items, availability, vegetarian/non-vegetarian marking and add-ons.
- Server-calculated quotes and immutable order/price/tax snapshots.
- POS order creation and counter recording of cash/UPI tenders.
- Order/payment state separation, idempotency, permissions and audit.

**Needed from the owner:** approved menu and add-on data, base prices, veg/non-veg labels, and CA-approved tax setup. Confirm the cash/UPI closeout process before pilot use.

## Phase 3 — Kitchen and opening-day operations

- One-station KDS with the agreed ticket states and role restrictions.
- Daily sales summary covering sales, refunds, taxes, tenders and exceptions.
- Reconciliation and operational checks for counter tenders and order routing.

**Needed from the owner:** kitchen station/workflow confirmation, the daily reconciliation owner, and sign-off on the daily summary contents.

## Phase 4 — Tier 2, only if time permits

- QR table ordering with pay-at-counter.
- Razorpay on-screen UPI QR with server-side verification.

**Needed from the owner:** QR/table workflow approval and Razorpay merchant/sandbox readiness. Cut these first if the opening date is at risk.

## Phase 5 — Tier 3, after opening

- Pricing engine in watch-only mode (no automatic customer price changes).
- Loyalty.
- Offline POS.
- Advanced reports.

**Needed from the owner:** prioritize these after opening using pilot evidence; no launch dependency is implied.

## The three agreed delivery tiers

These are launch priority tiers, not backlog P0/P1/P2 labels.

| Tier | Scope |
|---|---|
| 1 — Must work on opening day | Staff login and roles; menu with veg/non-veg marking and add-ons; POS orders with server-calculated prices; kitchen display; cash/UPI recording at the counter; daily sales summary. |
| 2 — Cut first if late | QR table ordering with pay-at-counter; Razorpay on-screen UPI QR with verification. |
| 3 — After opening | Pricing engine in watch-only mode; loyalty; offline POS; advanced reports. |

Phase 1 is foundation and staff shell only. Phase 2 starts menu and POS; Phase 3 follows with KDS and remaining opening-day operations. Tier 1 is complete only after those later phases are delivered.

## API route proposals for owner approval

All paths below are under `/api/v1`. These proposals resolve conflicting paths in the current API notes; they are not approved implementation changes yet.

| Operation | Proposed canonical route | Replaces / resolves |
|---|---|---|
| Read outlet menu | `GET /outlets/{outletId}/menu` | Competing `/public/menu` path. Public access must be authorized by a valid QR token that resolves to this outlet; never trust a free-form outlet ID from a guest. |
| Create menu item | `POST /outlets/{outletId}/menu/items` | Existing `/admin/menu/items`. |
| Update menu item | `PATCH /outlets/{outletId}/menu/items/{itemId}` | Existing `/admin/menu/items/{itemId}`. |
| Record an order tender | `POST /orders/{orderId}/tenders` | Replaces `/pos/orders/{orderId}/tenders`. |
| Synchronize offline operations | `POST /offline/sync` | Replaces `/pos/sync/batch`. |

Other operations retain their existing logical routes unless a later decision changes them. Owner approval is required before treating this list as the API contract.

## Explicit exclusions from the opening-day scope

- Dynamic customer-facing price changes; watch-only pricing is Tier 3.
- QR ordering and Razorpay UPI QR are Tier 2, not opening-day prerequisites.
- Platform operator role, multi-business/multi-outlet onboarding, and SaaS billing.
- Recipe costing, supplier purchasing, delivery marketplace integrations, and advanced reporting.

## Safety and implementation gates

- The server calculates prices, totals, tax and payment state; never trust client-supplied values for these.
- Preserve order/menu/tax snapshots and audit sensitive changes.
- Keep tenant and outlet authorization server-side.
- Do not enable live dynamic pricing as part of this roadmap without a separate approved scope and release gate.
