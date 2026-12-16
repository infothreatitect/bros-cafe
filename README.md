# The Food Exchange by Bros

Phase 1 foundation is in progress. This repository currently contains a staff-only frontend shell, local Firebase Auth/Functions/Hosting emulators, and the initial PostgreSQL identity and audit schema.

No menu, POS, kitchen display, QR ordering, or payment features are included.

## Local development

Install the root, frontend, and Functions dependencies with `npm install`, `npm install --prefix frontend`, and `npm install --prefix functions`.

Build the frontend and Functions with `npm run build:frontend` and `npm run build:functions`. The frontend build is written to `web/` for the Hosting emulator.

Run the frontend checks with `npm run lint:frontend` and `npm run test:frontend`.

Start only the local Firebase demo emulators with:

```text
npx firebase-tools emulators:start --only auth,functions,hosting --project demo-bros-cafe
```

Open the app at `http://127.0.0.1:5000` and the Emulator UI at `http://127.0.0.1:4000`. Staff accounts are created in the local Auth Emulator UI; the app has no public sign-up.

Run the PostgreSQL check with `npm run check:db` and apply pending additive migrations with `npm run db:migrate`.

To enable the owner shell for a local test account, create the account in the Auth Emulator UI, then run `npm run provision:demo-owner -- <uid> <email> "<business name>"`. The script verifies that the account exists in the local Auth emulator before adding its membership to PostgreSQL. It does not create passwords or add a public sign-up flow.
