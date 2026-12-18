# Local run guide

This guide starts the café app on your own computer or in GitHub Codespaces.
It uses only the local Firebase Emulator Suite and the local database settings.
It does not use Neon or a live Firebase project.

## 1. Use Node.js 22

Open a Bash terminal in the project folder (`/workspaces/bros-cafe` in
Codespaces).

```bash
nvm install 22
nvm use 22
node --version
```

The version printed by `node --version` should begin with `v22`.

## 2. Install dependencies

```bash
npm ci
npm ci --prefix functions
npm ci --prefix frontend
```

## 3. Build the app

Run both builds:

```bash
npm run build:functions
npm run build:frontend
```

The frontend build writes the Hosting files to `web/`.

## 4. Set local database environment values

The project root `.env` is git-ignored. It must contain
`MIGRATION_DATABASE_URL` for the account seed script.

The Functions emulator also needs `DATABASE_URL`. Create the git-ignored file
`functions/.env` and put this one line in it:

```text
DATABASE_URL=<your local DATABASE_URL>
```

Do not paste the connection string into chat or commit it. The Firebase CLI
loads `functions/.env` for the Functions emulator, and the Functions code reads
only `DATABASE_URL`.

## 5. Start the local emulators

Create the ignored emulator import/export folder, then run the exact command:

```bash
mkdir -p .firebase/emulator-data
npx firebase-tools emulators:start --only auth,functions,hosting --project demo-bros-cafe --import .firebase/emulator-data --export-on-exit .firebase/emulator-data
```

The import/export folder is ignored by Git. Auth accounts are saved there when
the emulator stops, so they survive later restarts.

Keep this terminal open. The emulator UI is at port `4000`, Hosting at `5000`,
Functions at `5001`, and Auth at `9099`.

## 6. Seed the four local accounts

In a second Bash terminal, run:

```bash
FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 GCLOUD_PROJECT=demo-bros-cafe npm run provision:dev-accounts
```

The seed script:

- refuses to run unless the Auth emulator host is set and the project id starts
  with `demo-`;
- creates or updates only the four local accounts;
- reads `MIGRATION_DATABASE_URL` from the root `.env`;
- uses the existing demo business and outlet without creating duplicates;
- writes random passwords to the git-ignored `.dev-accounts.local` file.

The script never prints passwords or connection strings. It is safe to rerun.
Open `.dev-accounts.local` in the editor to read the four passwords.

## 7. Open the Codespaces ports

In the Codespaces **Ports** tab, forward these ports and keep them private:

- `5000` — the web app
- `4000` — Emulator UI
- `5001` — Functions emulator
- `9099` — Auth emulator

Open the forwarded `5000` address in your browser.

## 8. Sign in

Use one email and password from `.dev-accounts.local`:

- `owner@test.local` — Business owner
- `manager@test.local` — Outlet manager
- `cashier@test.local` — Cashier
- `kitchen@test.local` — Kitchen staff

After sign-in, the app opens on the Overview screen. The navigation shown
depends on the role.

## 9. Manual role checks

For each role, sign out after the check. Type the forbidden address in the
browser address bar, not in a search box.

| Role | Expected landing and navigation | Forbidden address to type | Expected result |
| --- | --- | --- | --- |
| Business owner | Overview; POS, Orders, Kitchen display, Menu, Pricing, Tables, Payments, Reports, Staff access, Business settings, Outlet access, My permissions, and Audit log | `/station-access` | Access denied |
| Outlet manager | Overview; POS, Orders, Kitchen display, Menu, Tables, Payments, Reports, Outlet access, My permissions, and Audit log | `/pricing` | Access denied |
| Cashier | Overview; POS, Orders, Kitchen display, Menu, Tables, Payments, and My permissions | `/reports` | Access denied |
| Kitchen staff | Overview; Kitchen display, My permissions, and Station access | `/pos` | Access denied |

For every role:

1. Sign in with the correct email and password.
2. Confirm the landing screen and navigation match the table.
3. Type the forbidden address and confirm **Access denied** appears.
4. Sign out.
5. Sign in with the same email but a wrong password.
6. Confirm sign-in is rejected.

## 10. Public QR routes

Public QR routes remain off. Do not set
`PUBLIC_QR_ROUTES_ENABLED=true` or
`VITE_PUBLIC_QR_ROUTES_ENABLED=true`.

## 11. Stop the emulators

In the emulator terminal, press `Ctrl+C`. The Auth emulator exports its data to
`.firebase/emulator-data` because `--export-on-exit` is set.
