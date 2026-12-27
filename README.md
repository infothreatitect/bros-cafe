# The Food Exchange by Bros

**New developer? Start with [the developer handover](docs/DEVELOPER_HANDOVER.md).**

Phase 1 foundation is in progress. It runs only on a local computer: a staff web app, local Firebase Auth/Functions/Hosting emulators, and a PostgreSQL development database on Neon. See `PROJECT_STATUS.md` for what works today.

## Local development

Install the root, frontend, and Functions dependencies with `npm install`, `npm install --prefix frontend`, and `npm install --prefix functions`.

Build the frontend and Functions with `npm run build:frontend` and `npm run build:functions`. The frontend build is written to `web/` for the Hosting emulator.

Run the frontend checks with `npm run lint:frontend` and `npm run test:frontend`.

Follow [the local run guide](docs/LOCAL_RUN_GUIDE.md) to set up `.env`, load the menu, start the app, create the four test accounts and check every role. The app has no public sign-up.

Run the PostgreSQL check with `npm run check:db` and apply pending additive migrations with `npm run db:migrate`.
