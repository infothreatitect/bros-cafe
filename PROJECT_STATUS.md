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

## Not included

- Menu, POS, kitchen display, QR ordering, payments, or pricing features.
- Production Firebase, deployment, billing, or Firebase login.

## Next

- Confirm the global Platform operator scope before adding role administration.
- Continue API, security, and UI tests as operational features are added.
- Complete the Neon backup/restore drill and document RPO/RTO (requires Neon console/provider settings).
- Use a matching Node 22 runtime for local Functions emulation before deployment; the host currently runs Node 24 and the emulator emits a compatibility warning.
