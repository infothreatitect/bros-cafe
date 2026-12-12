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

## Not included

- Menu, POS, kitchen display, QR ordering, payments, or pricing features.
- Production Firebase, deployment, billing, or Firebase login.

## Next

- Confirm the global Platform operator scope before adding role administration.
- Create a test account in the local Auth Emulator UI and run owner provisioning with its UID and email.
- Add broader API and UI tests, then continue the operational foundation in roadmap order.
- Define and verify the database backup and restore process (Neon provider backup settings and a non-production restore drill remain manual).
- Use a matching Node 22 runtime for local Functions emulation before deployment; the installed Node 24 currently works but emits a compatibility warning.
