# Local run guide

This guide starts the café app on your Windows laptop. Type the commands in
PowerShell, inside the `bros-cafe` folder. The sign-in accounts live only on
your laptop. The menu and orders live in the Neon development database.

## 1. One-time setup

Install **Node.js 24**, then check it. The answer should begin with `v24`.

```powershell
node --version
```

Install the project's packages:

```powershell
npm ci
npm ci --prefix functions
npm ci --prefix frontend
```

`npm ci --prefix functions` may warn that it wants Node 22. That is expected:
22 is what the cloud will use, and 24 works on the laptop.

Copy `.env.example` to `.env` and fill in the four Neon addresses yourself.
Never paste them into a chat, and never commit this file.

- `MIGRATION_DATABASE_URL`: development branch, owner login
- `DATABASE_URL`: development branch, `bros_app` login
- `TEST_MIGRATION_DATABASE_URL`: test branch, owner login
- `TEST_DATABASE_URL`: test branch, `bros_app` login

Everything reads this one file. A separate `functions/.env` is not needed.

## 2. Update the database

Run this after every update of the code. It is safe to repeat.

```powershell
npm run db:migrate
```

## 3. Set the café name, tables and menu

Each command first shows a **preview** and saves nothing:

```powershell
npm run setup:outlet
npm run import:menu
```

If the preview looks right, save it:

```powershell
npm run setup:outlet -- --apply
npm run import:menu -- --apply
```

`setup:outlet` sets the business name, the outlet name and Table 1 to Table 7,
and takes the four demo tables out of service.

It also saves the details printed on the bill. Open `scripts/setup-outlet.mjs`,
find the line that starts with `const billDetails`, and type between the quotes:

```js
const billDetails = { address: "Shop 1, Example Road, Virar", phone: "00000 00000", fssai_number: "12345678901234" };
```

Then run the preview and the `--apply` command above. An empty one is left off
the bill. The FSSAI number must have exactly 14 digits.

`import:menu` makes the menu match `data/menu.csv`:

- Edit the file in Excel or VS Code and keep the heading line. `notes` is `veg`,
  `non-veg` or empty. An empty one shows as "Not marked" in the app.
- Changed prices and markings are updated. Items marked sold out stay sold out.
- An item missing from the file is **hidden, not deleted**, because old orders
  still point at it. Put it back in the file to show it again.
- If somebody changed the menu on the app's Menu page after the last import, saving
  the file is refused, because it would undo those changes. To undo them on purpose,
  use `npm run import:menu -- --apply --force`. Sold out does not count.
- Changing an item's name in the file hides the old item and adds a new one.
- Add-ons are in `data/addons.csv`. `applies_to` lists categories or items from
  the menu file, separated by `;`, such as `Burgers; Classic Fries`.
- If a line has a mistake, the line number is shown and nothing is saved.

## 4. Build and start the app

```powershell
npm run build:functions
npm run build:frontend
npm run emulators:start
```

The first start downloads Firebase's tools. Wait for **All emulators ready**
and keep this window open.

First close any VS Code window connected to a Codespace. It uses the same
addresses, so the browser and the account tool could reach the Codespace instead.

## 5. Create the four test accounts

In a **second** PowerShell window, with the app still running:

```powershell
npm run provision:dev-accounts
```

The passwords are saved in `.dev-accounts.local`, which Git ignores. Running the
command again makes new passwords.

## 6. Open the app

Open `http://127.0.0.1:5000` and sign in with an email and password from
`.dev-accounts.local`. The first page after a start can take several seconds.

| Account | Role | An address that must say "Access denied" |
| --- | --- | --- |
| `owner@test.local` | Business owner | `/station-access` |
| `manager@test.local` | Outlet manager | `/pricing` |
| `cashier@test.local` | Cashier | `/reports` |
| `kitchen@test.local` | Kitchen staff | `/pos` |

To try everything yourself, step by step, use [Try the app](TRY_THE_APP.md).

## 7. Check every role automatically

With the app running and the accounts created:

```powershell
npm run check:roles
```

It signs in as each role, tries every server address and ends with PASS or FAIL.
It saves no menu, order or payment. The two QR addresses expect 404 because they
are not built yet.

## 8. Stop the app

Press `Ctrl+C` **once** in the first window and wait. The accounts are saved for
next time. Pressing it twice can lose them; if so, repeat step 5.

## 9. Tests

```powershell
npm run test:scripts
npm test --prefix functions
npm run test:frontend
```

The database tests use only the Neon **test** branch. Update that branch first:

```powershell
npm run db:migrate:test
$env:ALLOW_DB_TESTS = '1'; npm run test:db --prefix functions
```

Public QR ordering stays off. Do not set `PUBLIC_QR_ROUTES_ENABLED` or
`VITE_PUBLIC_QR_ROUTES_ENABLED`.
