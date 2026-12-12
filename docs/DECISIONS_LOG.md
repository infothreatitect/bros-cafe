# Decisions Log

## Confirmed setup decisions

- Neon PostgreSQL is the only connected cloud service for now. Use its free plan while building.
- Firebase runs only in the local Emulator Suite with a `demo-` project ID until a later connection phase.
- Use Firebase Auth and Cloud Functions from the start of application development so authentication and the backend do not need to be rewritten later.
- Connect Razorpay in a later phase.
- Use React, TypeScript, and Tailwind CSS for the frontend.
- Use standard PostgreSQL features only so the database provider can be changed after go-live.
- Run the Firebase CLI through `npx firebase-tools` on this machine because the global command is not on PATH.
- Phase 1 frontend uses Vite and React Router. The Vite build writes to `web/` for local Hosting.
- The frontend has staff email/password sign-in only. Create test accounts in the local Auth Emulator UI; do not add public sign-up.
- Prices, totals, and payment status remain server-authoritative; money is stored as integer paise.

## Phase 1 implementation notes

- The local Functions API verifies Firebase Auth emulator tokens and reads staff membership from PostgreSQL.
- The first additive migration creates only identity, membership, business/outlet foundation, and append-only audit tables. Operational café tables and features are not included yet.
- The initial membership constraints treat Platform operator as a global role, Business owner as business-scoped, and Outlet manager, Cashier, and Kitchen staff as outlet-scoped. Confirm this scope before expanding role administration.
- Staff profile lookups and demo owner membership provisioning create append-only audit events. The local Auth Emulator UI is the only source for demo test accounts.
- The Phase 1 operational demo includes menu, table, quote, order, tender, KDS, report, audit, POS, and public QR UI. Dynamic pricing, live gateway payments, final tax invoicing, offline sync, and live Firebase remain disabled until their documented approval gates are complete.
