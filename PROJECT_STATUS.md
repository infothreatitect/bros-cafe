# Project Status

**Current phase:** Phase 1 — operational foundation (in progress)

## Done

- Added the Vite, React, TypeScript, Tailwind CSS, and React Router frontend shell.
- Added staff-only email/password sign-in through the local Firebase Auth emulator; public sign-up is not available.
- Added role-specific navigation using the documented staff role names.
- Added the local Cloud Functions API, which verifies emulator tokens and reads active staff memberships from PostgreSQL.
- Added a local-only owner provisioning script that checks the account exists in the Auth emulator before assigning a membership.
- Enabled the Auth, Functions, Hosting, and Emulator UI services for the `demo-bros-cafe` project.
- Added and applied the initial additive PostgreSQL migration for businesses, outlets, users, memberships, and append-only audit events.
- Added database connection and migration commands without exposing `.env` values.
- Added server-written audit events for staff-profile lookups and demo owner membership provisioning.
- Created a synthetic local demo owner account and Business owner membership in the `demo-bros-cafe` Auth and Neon databases.
- Verified a local dummy Business owner login through the browser workspace.
- Added broader role-navigation tests and verified emulator routes after a clean restart.
- Added a migrated operational foundation for menu categories/items, tables, quotes, orders, payment allocations, and kitchen tickets.
- Added server-authoritative Functions endpoints for menu, quotes, orders, tenders, tables, KDS transitions, reports, and audit history.
- Rebuilt the staff workspace and login with a responsive Liquid Glass / glassmorphism visual system.
- Added the demo-only public QR menu page and five-minute server quote endpoint; both remain disabled by default until token validation is implemented.
- Hardened every staff API route with one deny-by-default permission map for the four pilot roles; Platform operator remains deferred.
- Rejected multiple active memberships and made the frontend display only the membership and permissions returned by the server.
- Added frontend route guards with an access-denied screen, and disabled public menu/quote/QR routes by default pending QR-token validation.
- Updated the H1 role map: cashiers can list/change table status and receive a read-only, limited kitchen view; QR issue/revoke permissions are mapped only for owner/manager and remain off. Audit-log access stays owner/manager only.
- Added a cashier cash-collection screen gated by `payments.tender.record`; it shows per-order amount due only, with no report aggregates.
- Added `migrations/003_qr_token_scoping.sql` from the laptop reference branch. This task did not run migrations or connect to Neon; the owner reports 003 was already applied to the development database, but this was not independently checked.
- Added database-free authorization tests for every staff endpoint/role pair, membership ambiguity, cross-business/outlet scope, public-route defaults, and frontend route permissions.
- Expanded authorization test output with named endpoint/role cases and an in-memory resource fixture that excludes another outlet and business.
- Added separate migration, runtime, test runtime, and test migration database URL names. The Functions runtime reads only `DATABASE_URL` and refuses to start when its login is a superuser or a `neon_superuser` member.
- Added a plain-SQL `bros_app` runtime role, verification SQL, explicit table grants, and migration 004 tenant-scoping constraints.
- Migration 004 adds tenant IDs and composite foreign keys to order lines, payment allocations, kitchen tickets, kitchen events, and QR tokens; it also adds a zero-tax outlet setting and removes demo tax.
- Added guarded database integration tests for tenant isolation, limited cashier responses, runtime-role restrictions, and migration 003/004 application. The tests are not run by the database-free test command.
- Added a development-only reset SQL file with an explicit safety setting; no reset script was added.
- Hardened the development reset with `IS DISTINCT FROM`, a required `app_meta.branch_config.environment='dev'` marker, and no schema `CREATE` privilege for `PUBLIC`.
- Made `database/roles/runtime_role.sql` role-only and documented that future migrations must grant every table privilege `bros_app` needs.
- Added `database/set_environment_marker.sql`, `docs/H2_RUNBOOK.md`, and a test-environment guard for database integration tests.
- Added transaction-safe runtime-role verification SQL and a non-running `scripts/verify-runtime-login.mjs` checker for the real `DATABASE_URL` login.
- Replaced the unreliable database-level environment setting with an `app_meta.branch_config` marker table. The development reset now reads that table and fails closed, database integration tests require the test marker through the test migration login, and the runtime-login checker reports only failed check names.
- Updated the H2 runbook for the separate migration/runtime URLs, direct migration/test connections, post-migration runtime verification, and the H3 demo-account provisioning deferment.
- Added a root `.nvmrc` containing Node 22.
- Added an idempotent local account seed for the four pilot roles. It refuses to run outside the local Auth emulator, writes random passwords only to the ignored `.dev-accounts.local` file, and provisions memberships for the existing demo business/outlet.
- Added `docs/LOCAL_RUN_GUIDE.md` with Node 22 setup, build and emulator commands, ignored Functions/database environment files, Codespaces ports, sign-in steps, role checks, and stop instructions.
- Changed quote creation to read `outlet_tax_settings`; tax is applied only when `is_enabled=true`, while order creation continues to use the quote's stored tax and total.
- Simplified `database/set_environment_marker.sql` to a Neon SQL Editor-safe script without the optional `REVOKE` block.

## Opening-day build

- **M1, S0 tools — done.** `emulators:start`, clearer account-creation errors and `check:roles`, which signs in as all four roles and tests every server address.
- **M1, S1 menu foundation — done in code.** Veg/non-veg marking (migration 005), menu import from `data/menu.csv`, outlet name and seven tables, updated Menu, POS and Tables screens.
- M1 was verified on a temporary local PostgreSQL 17, not on Neon: migrations 001-005, 7 database tests, both setup commands (preview, save, repeat, bad file) and 68 of 68 role checks. The Menu, POS and Tables screens were checked in a browser.
- **M2 add-ons — done in code.** Migration 006, `data/addons.csv` (sample list) loaded by `import:menu`, add-on choices in the POS cart, server-checked prices, and add-ons shown to the kitchen.
- Fixed with M2: saving an order, a payment or a kitchen step failed after migration 004, because the business and outlet were not filled in.
- M2 was also verified only on the temporary database: 8 database tests, 68 of 68 role checks, and full orders from POS to kitchen and cash.
- **Applied on Neon on 2026-12-23:** migrations 005 and 006 on the development and test branches; café name, outlet name, seven tables, sample menu and add-ons on development. 8 database tests and 68 of 68 role checks pass there.
- **M3 tables and order numbers — done.** The POS asks for a table or takeaway, the table is marked busy, and orders get daily numbers such as `#001` (migration 007, on both Neon branches). Kitchen, order and payment screens show the table.
- M3 checks: 12 database tests and 68 of 68 role checks on Neon, one test order (`#001`, takeaway) on development, and browser checks for double taps, lost replies, price changes and tables out of service on the temporary database.
- **M4 payments, cancelling and the bill — done.** Each order has its own page to take cash or UPI (also in parts), undo a wrong payment, cancel, and print the bill (migration 008, on both Neon branches).
- M4 checks: 14 database tests and 80 of 80 role checks on Neon, and browser checks on the temporary database for split payments, lost replies, double taps, undo, cancel, stale pages and the printed bill as PDF at 80 mm and A4. No real printer was tried.
- **M5 kitchen screen — done.** It updates by itself every 5 seconds, shows the longest wait first, marks orders late after 15 minutes, rings for new and cancelled orders, and says when it has stopped updating. Cashiers see the same page without buttons. No migration was needed.
- M5 checks: 14 database tests and 80 of 80 role checks on Neon, and browser checks on the temporary database for lost internet, slow answers, double taps, two screens at once, sound, cancelled orders and phone and tablet sizes. The café's own tablet was not tried.
- **M6 daily summary — done.** Reports shows one café day: orders, money by cash and UPI, and things to check. It can go back to earlier days. Overview works for all four roles, and only the owner and manager see money (migration 009, on both Neon branches).
- **M7 menu editor — done.** The owner and manager add, change, hide and show again items and add-ons, and rename categories, on the Menu page. Migration 010 is on both Neon branches. The file import refuses to undo changes made in the app unless it is forced.
- M6 checks: 16 database tests and 80 of 80 role checks on Neon, and browser checks on the temporary database that compare the pages with separate sums from the database, for all four roles, lost internet, slow answers and phone and laptop sizes.

## Not included

- Live dynamic pricing activation, production Razorpay payments, final CA-approved tax invoicing, and pilot hardware integration.
- Production Firebase, deployment, billing, or Firebase login.
- Public QR ordering and public quote routes remain disabled until a later task validates QR tokens.
- QR issue/revoke endpoint handlers, QR management screens, and the laptop guest QR endpoints/page were not ported.

## Next

- The final menu and add-on list, when the client provides them.
- The café's address, phone and 14-digit FSSAI number for the bill, in `scripts/setup-outlet.mjs`. The FSSAI number should be there before opening day.
- The client confirms the FSSAI rule, and their CA checks the bill.
- M8 opening-day walkthrough (on the café's own tablet, with sound).
- Confirm the global Platform operator scope before expanding role administration.
- Complete end-to-end browser test timing for cold-start Functions requests.
- Continue pricing worker, loyalty ledger, and offline sync implementation.
- Complete the Neon backup/restore drill and document RPO/RTO (requires Neon console/provider settings).
- Choose the cloud Functions runtime at deployment. Local tools use Node 24.
