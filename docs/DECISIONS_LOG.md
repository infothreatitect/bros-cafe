# Decisions Log

## Confirmed setup decisions

- Neon PostgreSQL is the only connected cloud service for now. Use its free plan while building.
- Firebase runs locally in the Emulator Suite with a `demo-` project ID until a later connection phase.
- Use Firebase Auth and Cloud Functions from the start of application development. Use the Functions emulator when function code exists.
- Use Vite with React, TypeScript, Tailwind CSS, and React Router for the frontend. The Vite build writes to `web/` for local Hosting.
- Staff sign in with named email/password accounts on the Firebase Auth emulator. Do not provide public sign-up; create test accounts in the local Auth Emulator UI.
- Use standard PostgreSQL features so the database provider can be changed after go-live.
- Run the Firebase CLI as `npx firebase-tools` on this machine because the global command is not on PATH.
- Keep the owner/migration database login for migrations only. The running application uses a separate least-privilege database login.
- Use one business and one outlet for the pilot, retaining both `business_id` and `outlet_id` in every application table.
- Pilot roles are Business owner, Outlet manager, Cashier, and Kitchen staff. Platform operator access is deferred.
- Prices, totals, and payment status remain server-authoritative; money is stored as integer paise.
- Call local tooling and environment setup the **Setup phase**. It is separate from roadmap Phase 0, which means business readiness.

## Neon integration-test database setup

Before the first database-backed staff slice or integration test:

1. In the existing Neon project, create a branch named `bros-cafe-test` from the branch used for development. Do not use production data.
2. Keep the branch's connection string separate from the development connection string. Store it locally as `TEST_DATABASE_URL` (for example, in a local ignored env file or Codespaces secret); do not paste it into chat or commit it.
3. Use the migration/owner login only to apply schema migrations. Create/use a separate least-privilege runtime login for application behavior tests.
4. Point integration tests only at `bros-cafe-test`. If the project has no separate development branch yet, create the test branch from the existing default branch and keep it test-only.

No new Neon project is needed. The owner creates the branch before the first DB-backed staff vertical slice; do not create or populate a production database for tests.

## Confirmed delivery scope

- **Phase 1:** foundation and staff shell only. The first visible outcome is a working named staff login followed by a role-based screen.
- **Phase 2:** menu and POS.
- **After Phase 2:** KDS and remaining opening-day operational features.
- The three delivery tiers are not backlog P0/P1/P2 labels:
  - **Tier 1, must work on opening day:** staff login and roles; menu with veg/non-veg marking and add-ons; POS orders with server-calculated prices; kitchen display; cash/UPI recording at the counter; daily sales summary.
  - **Tier 2, cut first if late:** QR table ordering with pay-at-counter; Razorpay on-screen UPI QR with verification.
  - **Tier 3, after opening:** pricing engine in watch-only mode; loyalty; offline POS; advanced reports.
- Keep the pilot to one business and one outlet. Include both IDs in every application table.

## API route decisions and approval

Confirmed canonical routes:

- `POST /orders/{orderId}/tenders`
- `POST /offline/sync`

Remaining proposed canonical routes, awaiting owner approval:

- `GET /outlets/{outletId}/menu` (resolves the competing `/public/menu` path; guest access must be bound to a valid QR token).
- `POST /outlets/{outletId}/menu/items` and `PATCH /outlets/{outletId}/menu/items/{itemId}` (replace `/admin/menu/items...`).

All paths are under `/api/v1`. Do not implement the proposed route changes until approved. The full route list and conflict mapping are in `docs/03_SCOPE_AND_ROADMAP.md` and `docs/17_DECISION_REGISTER.md`.

## H1 pilot authorization decisions

- Pilot roles are Business owner, Outlet manager, Cashier, and Kitchen staff. Platform operator remains deferred and is not accepted as a pilot role.
- Staff endpoints use a central permission map and deny by default. `/me` is available to all four roles; menu reads, staff quotes, order reads/creation, and tender recording are available to owner, manager, and cashier; menu writes are owner/manager only.
- Table listing and status changes are available to owner, manager, and cashier. QR create/revoke permissions are mapped only for owner and manager; those staff routes and management screens remain off.
- Kitchen ticket reads are available to owner, manager, kitchen staff, and cashier. A cashier receives only order number, table label, ticket status, and item names/quantities, with no notes, customer details, or transition controls. Kitchen transitions remain owner/manager/kitchen staff only.
- Report summaries and audit-log reads remain owner/manager only. Cashier cash collection uses `payments.tender.record` and has no report aggregates.
- A user with more than one active membership receives an explicit 403 instead of an arbitrary membership selection. The frontend displays only the single membership and permission list returned by the server.
- Staff screens are guarded in the frontend for usability; server-side authorization remains authoritative.
- Public menu, public quote, and QR routes remain off by default. The current public route gates require explicit `PUBLIC_QR_ROUTES_ENABLED=true` on Functions and `VITE_PUBLIC_QR_ROUTES_ENABLED=true` in the frontend; do not enable them until QR token validation is implemented and approved.
- H1 authorization tests use in-memory/pure policy checks and do not connect to Neon or change schema.

## Migration 003 and I1 decisions

- `migrations/003_qr_token_scoping.sql` was copied exactly from the laptop reference branch. This task did not run migrations or connect to Neon. The owner reports migration 003 was already applied to the development database; that was not independently verified here.
- `scripts/migrate.mjs` checks `schema_migrations.filename` for each migration filename and skips that file if it is already recorded. Therefore it will skip `003_qr_token_scoping.sql` on the development database if that exact filename is recorded there.
- Cashiers may list tables and change table status. Cashier kitchen access is read-only and limited to the approved fields above.
- Only Business owner and Outlet manager have QR create/revoke permissions. Those endpoint handlers and management screens are not included in this integration.
- Audit-log access remains limited to Business owner and Outlet manager. More than one active membership continues to be rejected.
- Public QR routes remain disabled by default.

## Existing implementation notes from the remote baseline

These notes describe code already present in the remote baseline; they do not expand the owner-approved delivery scope above.

- The local Functions API verifies Firebase Auth emulator tokens and reads staff membership from PostgreSQL.
- The first additive migration creates identity, membership, business/outlet foundation, and append-only audit tables. Operational café tables and features are not included in that migration.
- Existing membership constraints include Platform operator as a global role, Business owner as business-scoped, and Outlet manager, Cashier, and Kitchen staff as outlet-scoped. Platform operator is deferred for this pilot; do not expose or extend that role as part of this phase.
- Staff profile lookups and demo owner membership provisioning create append-only audit events. The local Auth Emulator UI is the only source for demo test accounts.
- The remote baseline includes menu, table, quote, order, tender, KDS, report, audit, POS, and public QR demo UI. These existing screens do not change the phased scope or mean the Tier 1 workflows are delivered. Dynamic pricing, live gateway payments, final tax invoicing, offline sync, and live Firebase remain disabled until their documented approval gates are complete.
