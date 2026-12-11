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

## Not included

- Menu, POS, kitchen display, QR ordering, payments, or pricing features.
- Production Firebase, deployment, billing, or Firebase login.

## Next

- Confirm the global Platform operator scope before adding role administration.
- Add audited staff provisioning and authentication events.
- Add broader API and UI tests, then continue the operational foundation in roadmap order.
- Define and verify the database backup and restore process.
- Use a matching Node 22 runtime before any future deployment; local Functions emulation currently uses the installed Node 24 with a compatibility warning.
