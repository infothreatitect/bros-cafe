# Project Status

**Current phase:** Phase 1 — local operational demo (in progress; not production-ready)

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
- Added outlet-membership selection support, server-side role checks, cashier financial-data redaction, bounded menu/order inputs, and server-enforced KDS transitions.
- Added one-time table QR token issuance and rotation; only token hashes are stored, and public menus, quotes, and guest orders are bound to an active table token.
- Guest QR ordering creates a local demo order and kitchen ticket; payment is still at the counter. The cashier screen can record cash against the server-calculated outstanding amount. Card and UPI are disabled. Order creation and tender recording use database transactions and idempotency keys.
- Added the additive migration that enforces the QR-token/table/outlet relationship.
- Rebuilt the staff workspace and login with a responsive Liquid Glass / glassmorphism visual system.
- Added a demo-only public QR menu, five-minute server quote, and guest order page.
- Removed misleading local-only pricing pause controls and hard-coded report chart values.
- Added focused kitchen-transition tests. Frontend and Functions builds and tests pass.

## Not included

- Dynamic pricing rules/worker and real pause/override controls.
- Razorpay integration, provider webhooks, refunds, and production payment reconciliation.
- CA-approved tax rules, invoices/receipts, and production financial workflows. Demo tax behavior is not tax advice and must not be used for live sales.
- Offline order sync, loyalty, complete staff administration, platform-operator workflows, and pilot hardware integration.
- Production Firebase, deployment, billing, or Firebase login.

## Next

- Confirm the global Platform operator scope before expanding role administration.
- Complete API integration tests for tenant isolation, role boundaries, QR replay/revocation, quote expiry, order/tender idempotency, and concurrent requests.
- Diagnose the current Functions Emulator timeout before relying on live end-to-end API checks. During this session, the existing local emulator ports were already occupied; a second start was refused. Hosting/UI returned HTTP 200, but Hosting served stale asset references (browser MIME error) and `/api/health` timed out. No existing emulator process was stopped.
- Confirm CA tax/invoice rules and the owner-approved price floor/ceiling before enabling financial production behavior.
- Continue pricing worker, loyalty ledger, offline sync, and security test implementation.
- Complete the Neon backup/restore drill and document RPO/RTO (requires Neon console/provider settings).
- Use a matching Node 22 runtime for local Functions emulation before deployment; the host currently runs Node 24 and the emulator emits a compatibility warning.
