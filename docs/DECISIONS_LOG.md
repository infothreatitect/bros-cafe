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

## H2a database access decisions

- Use four clearly separate database URL variables:
  - `MIGRATION_DATABASE_URL` for owner-login migration and provisioning scripts.
  - `DATABASE_URL` for the limited runtime login used only by Cloud Functions.
  - `TEST_DATABASE_URL` for the limited runtime login on the Neon test branch.
  - `TEST_MIGRATION_DATABASE_URL` for the owner login on the Neon test branch.
- Never print or log a connection string. The Functions runtime reads only `DATABASE_URL` and checks `rolsuper` plus membership in `neon_superuser` before serving requests.
- Neon’s current documentation confirms that Console, CLI/API, and default CLI-created roles receive `neon_superuser` powers. The `bros_app` runtime role is therefore created with plain SQL and receives explicit, table-specific grants.
- `bros_app` has CONNECT and schema USAGE, but no CREATE, role-management, superuser, or `BYPASSRLS` capability. It has no DELETE privilege. Append-only `audit_events` and `kitchen_events` receive only SELECT/INSERT, while `kitchen_tickets`, `orders`, and other mutable operational tables receive the required SELECT/INSERT/UPDATE privileges.
- Migration 004 contains explicit `GRANT` statements rather than relying on default privileges. Explicit grants are easier to review and remain correct when a new table or future default rule changes; default privileges could otherwise give the role more access than intended.
- Every future migration that creates a table must explicitly `GRANT` the privileges that `bros_app` needs for that table. The role-only setup SQL must not receive table grants.
- Migration 004 adds `business_id` and `outlet_id` to tenant child tables and uses composite foreign keys. A child row can therefore point only to a parent from the same business and outlet.
- The demo seed is non-GST: `outlet_tax_settings` starts with `is_enabled=false` and `tax_rate_basis_points=0`, and existing demo menu items are changed to zero tax.
- Database integration tests require `ALLOW_DB_TESTS=1`, `TEST_DATABASE_URL`, and `TEST_MIGRATION_DATABASE_URL`. They refuse to run if test URLs match development URLs or each other. Runtime checks use `TEST_DATABASE_URL`; the owner login is used only to seed and clean test data and to apply migrations to a temporary schema.
- Database integration tests require `app_meta.branch_config.environment='test'`, read through the test migration login. The test runtime login is not used for the marker check.
- `database/set_environment_marker.sql` creates `app_meta` and `app_meta.branch_config` if missing and upserts the singleton row to `environment='dev'`. It has no `REVOKE` block because `bros_app` has no access to `app_meta` by default. Change the one quoted value to `'test'` for the test branch.
- `app_meta.branch_config` uses a boolean singleton primary key with a default and check, plus non-null text environment restricted to `dev` or `test`.
- The development reset SQL is intentionally not exposed through a script. It requires a custom safety setting and is only for a development database.
- `database/dev-reset.sql` requires both `app.allow_dev_reset='YES_I_UNDERSTAND_DEV_RESET'` and `app_meta.branch_config.environment='dev'`. It uses `IS DISTINCT FROM`, handles a missing table, and fails closed for a missing row or NULL value. It reads `app_meta` but does not alter it.
- `database/roles/runtime_role.sql` creates or alters `bros_app` and grants only role-level `CONNECT` and schema `USAGE`. Table privileges live in migrations; migration 004 contains the current explicit grants.
- `database/roles/verify_runtime_role.sql` grants `bros_app` to the owner login with `INHERIT FALSE` and `SET TRUE`, switches roles, checks denials, then resets and revokes the membership in one transaction.
- `scripts/verify-runtime-login.mjs` connects with `DATABASE_URL` and checks the real runtime login's denials and positive table privileges. A failed check prints only its check name, never connection details or server messages. It is a manual checker and was not run.
- `docs/H2_RUNBOOK.md` is the supported fresh-reset and test-branch setup order. It separates migration and runtime URLs, requires direct non-pooled migration/test URLs, runs the runtime-login checker after migrations, and defers demo-account provisioning to H3. Migrations are applied only by `npm run db:migrate`.
- The root `.nvmrc` selected Node 22 to match the Functions package target. Replaced by Node 24, see "Opening-day build decisions".

## H3 local account and emulator decisions

- The local account seed is `scripts/seed-dev-accounts.mjs`. It refuses to run unless `FIREBASE_AUTH_EMULATOR_HOST` is set and the Firebase project id starts with `demo-`.
- The seed creates or updates the four named local accounts with random passwords. Passwords are written only to the git-ignored `.dev-accounts.local` file and are never printed.
- The seed reads `MIGRATION_DATABASE_URL`, requires exactly one active demo business/outlet from migration 002, and does not create businesses or outlets.
- Each provisioned user receives exactly one active membership. The seed deactivates prior active memberships, reactivates or inserts the intended membership, and writes one append-only audit event for each provision.
- The emulator import/export folder is `.firebase/emulator-data`, which is git-ignored. The Functions emulator reads `DATABASE_URL` from the root `.env` (`functions/src/database.ts`); no `functions/.env` is needed.
- Public QR routes remain disabled by default. The H3 run guide does not enable either public-route environment flag.
- Quote creation reads `outlet_tax_settings`. The setting's rate applies only when `is_enabled=true`; otherwise tax is zero. Order creation continues to use the quote's stored subtotal, tax, and total.

## Opening-day build decisions

Agreed by the owner:

- Node 24 locally. `functions/package.json` stays at Node 22 until the cloud runtime is chosen at deployment.
- Veg/non-veg comes from the menu file. An unmarked item shows a "Not marked" warning; nothing is guessed. Colour is always paired with a text label.
- Add-ons are one shared list linked to items, or to a whole category at once.
- Dine-in orders pick one of the 7 real tables. Takeaway has no table.
- UPI is shown as "UPI — recorded by staff, NOT verified by a gateway".
- The kitchen screen refreshes every 5 seconds. The last step is stored as `SERVED` and shown as "Handed over". The rest of the agreed design is in `.planning/phases/05-kitchen-screen/05-CONTEXT.md`.
- The daily summary uses the calendar day with a changeable 4 AM cutoff.
- Order numbers are unique and restart each day, such as `#001`.
- Cashier, manager or owner can cancel before the kitchen accepts. After that only manager or owner, with a required reason and an audit record.
- Bills print through the browser. Menu editing extends the existing Menu page.
- Development happens on the owner's laptop, not in the Codespace. Finished work goes to separate GitHub branches; `main` changes only when the owner agrees.

Menu foundation:

- `data/menu.csv` is a **sample** menu. The owner will replace it. Pasta markings were assumed to be veg.
- `npm run import:menu` and `npm run setup:outlet` preview by default and save only with `--apply`. Each runs in one transaction and writes one audit event.
- Items missing from the file are set to `PAUSED` and shown as "Hidden". Items are never deleted, because order lines refer to them.
- An import does not change `SOLD_OUT`, but it does bring back a `PAUSED` item that is in the file. If the menu was changed in the app after the last import, saving the file is refused unless `--force` is added.
- The account seed finds the only active outlet instead of looking for the old demo names.

Add-ons and customer ordering:

- `data/addons.csv` is a **sample** list. `applies_to` names categories or items from `menu.csv`, separated by `;`. The same `npm run import:menu` loads both files.
- `menu_modifiers` holds the shared list and `menu_modifier_links` says where each add-on is offered. Since migration 010 the app can change both. It can delete links, never items, categories or add-ons.
- An order line's `unit_price_minor` includes its add-ons. `modifier_snapshot` keeps each add-on's name and price as they were at the time of the order.
- Customer QR ordering comes after the opening-day basics. Customers pay at the counter, and the kitchen starts only after staff accept the order.

Tables and order numbers:

- The café day starts at `outlets.day_starts_at` (4 AM). `outlet_business_day()` works it out, and the daily summary should use it too.
- `next_order_number()` locks one counter row per outlet and day, so numbers cannot repeat and a failed order leaves no gap.
- One price quote becomes at most one order. Sending the same quote again returns the order already saved.
- Kitchen screens show only the current café day, because numbers repeat on other days. An order still open at 4 AM leaves the kitchen screen but stays in Orders.
- `npm run db:migrate` always uses the project's `.env`, even with `node --env-file`. Try a new migration in a separate copy of the project first.

Payments, cancelling and the bill:

- Paying, undoing, cancelling and kitchen steps lock the order first, so they take turns. Their totals are read after the lock.
- The app may change only the state and undo reason of a saved payment, never its amount or type.
- Cancelling a paid order needs the exact amount handed back. If the payments changed in the meantime it is refused.
- Kitchen staff cannot cancel. Cancelling does not free the table.
- The order page sends the same payment key until it shows what was saved, so a retry cannot count twice.
- The bill is a plain bill without GST, printed only after the latest payments are loaded.
- The Payments page is the same for every role and lists only unpaid orders. The owner's three count cards were removed.

Daily summary:

- Money counts on the café day it moved, using `created_at` and `undone_at` (migration 009). A finished day's money never changes. Orders count on the day they were placed.
- The totals are worked out from the recorded payments each time. There is no "close the day" button and no typed-in cash count for now.
- The rest of the agreed design is in `.planning/phases/06-daily-summary/06-CONTEXT.md`.

Menu editor:

- A form is saved only if nobody else saved the same item or add-on since it was opened (`version`). Switching sold out or hidden does not count as such a change.
- Every change and its history line, with old and new values, are saved in one transaction.
- The five-minute price promise covers the price only. An item that was hidden or sold out meanwhile is refused when the order is placed.
- After an unclear answer the POS keeps its price quote until the server says the order was not saved. Otherwise one order could be sent twice.
- The rest of the agreed design is in `.planning/phases/07-menu-editor/07-CONTEXT.md`.

## Existing implementation notes from the remote baseline

These notes describe code already present in the remote baseline; they do not expand the owner-approved delivery scope above.

- The local Functions API verifies Firebase Auth emulator tokens and reads staff membership from PostgreSQL.
- The first additive migration creates identity, membership, business/outlet foundation, and append-only audit tables. Operational café tables and features are not included in that migration.
- Existing membership constraints include Platform operator as a global role, Business owner as business-scoped, and Outlet manager, Cashier, and Kitchen staff as outlet-scoped. Platform operator is deferred for this pilot; do not expose or extend that role as part of this phase.
- Staff profile lookups and demo owner membership provisioning create append-only audit events. The local Auth Emulator UI is the only source for demo test accounts.
- The remote baseline includes menu, table, quote, order, tender, KDS, report, audit, POS, and public QR demo UI. These existing screens do not change the phased scope or mean the Tier 1 workflows are delivered. Dynamic pricing, live gateway payments, final tax invoicing, offline sync, and live Firebase remain disabled until their documented approval gates are complete.
