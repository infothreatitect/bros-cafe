# Decisions Log

## Confirmed setup decisions

- Neon PostgreSQL is the only connected cloud service for now. Use its free plan while building.
- Firebase runs locally in the Emulator Suite until a later connection phase.
- Use Firebase Auth and Cloud Functions from the start of application development. Use the Functions emulator when function code exists.
- Use Vite for the frontend, with React, TypeScript, and Tailwind CSS.
- Staff sign in with named email/password accounts on the Auth emulator. Do not provide public sign-up.
- Use standard PostgreSQL features so the database provider can be changed after go-live.
- Run the Firebase CLI as `npx firebase-tools` on this machine because the global command is not on PATH.
- Keep the owner/migration database login for migrations only. The running application uses a separate least-privilege database login.
- Use one business and one outlet for the pilot, while retaining both `business_id` and `outlet_id` in every application table.
- Pilot roles are Business owner, Outlet manager, Cashier, and Kitchen staff. Platform operator access is deferred.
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
