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
- Added database-free authorization tests for every staff endpoint/role pair, membership ambiguity, cross-business/outlet scope, public-route defaults, and frontend route permissions.
- Expanded authorization test output with named endpoint/role cases and an in-memory resource fixture that excludes another outlet and business.

## Not included

- Live dynamic pricing activation, production Razorpay payments, final CA-approved tax invoicing, and pilot hardware integration.
- Production Firebase, deployment, billing, or Firebase login.
- Public QR ordering and public quote routes remain disabled until a later task validates QR tokens.

## Next

- Confirm the global Platform operator scope before expanding role administration.
- Complete end-to-end browser test timing for cold-start Functions requests.
- Continue pricing worker, loyalty ledger, and offline sync implementation.
- Complete the Neon backup/restore drill and document RPO/RTO (requires Neon console/provider settings).
- Use a matching Node 22 runtime for local Functions emulation before deployment; the host currently runs Node 24 and the emulator emits a compatibility warning.
