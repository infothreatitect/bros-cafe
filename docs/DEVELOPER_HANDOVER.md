# Developer handover

**Product:** ordering and counter app for THE FOOD EXCHANGE - BY BROS, a café in Virar, Mumbai.
7 tables, 4 staff, about 50 to 60 orders a day. It opens in the 2nd or 3rd week of January 2027.
The opening-day basics should be ready by about 30 December 2026.

**In one line:** the staff app works from end to end on a local computer, and its screens are
already connected to the backend. What is left is the visual finish, the pages that are still empty,
customer ordering by QR code, and putting it online.

## 1. What is done and what is left

| Screen | Address | State |
| --- | --- | --- |
| Sign in | `/login` | Works. The text still says "emulator" |
| Overview | `/` | Works, different for each role |
| POS | `/pos` | Works: table or takeaway, add-ons, server-checked price |
| Orders, one order | `/orders`, `/orders/:orderId` | Works: cash and UPI, part payments, undo, cancel, print bill |
| Kitchen display | `/kds` | Works: refreshes every 5 seconds, sound, late orders |
| Menu | `/menu` | Works: add, change, hide, sold out, add-ons |
| Tables, Payments, Reports, Audit log | `/tables`, `/payments`, `/reports`, `/audit` | Work |
| Pricing | `/pricing` | Picture only. The button does nothing on the server |
| Staff access, Business settings, Outlet access, My permissions, Station access | see `App.tsx` | Title only, no backend |
| Customer QR menu | `/qr/:token` | Old demo, switched off. See section 7 |
| Online version | | Does not exist yet. See section 8 |

Suggested order: run it (section 2), try it with [TRY_THE_APP.md](TRY_THE_APP.md), finish the look of
the working screens, go online, practice day, then customer ordering. The owner decided that
customer ordering comes **after** the opening-day basics.

## 2. Run it on your computer

You need Node.js 24 and Docker Desktop. You do **not** need any password from the owner: this uses
your own empty database. Commands are for PowerShell, in the project's main folder.

**Install**

```powershell
npm ci
npm ci --prefix functions
npm ci --prefix frontend
```

A warning that functions wants Node 22 is expected.

**Make a local database**

```powershell
docker run -d --name bros-cafe-db -p 127.0.0.1:5433:5432 -e POSTGRES_PASSWORD=local-only -e POSTGRES_DB=bros_cafe postgres:17-alpine
docker cp database bros-cafe-db:/setup
docker exec bros-cafe-db psql -U postgres -d bros_cafe -v ON_ERROR_STOP=1 -f /setup/roles/runtime_role.sql
docker exec bros-cafe-db psql -U postgres -d bros_cafe -c "ALTER ROLE bros_app PASSWORD 'local-only'"
```

If the third command says it cannot connect, the database is still starting. Wait a few seconds.

**Create a file named `.env`** in the main folder with these two lines. Git ignores it.

```text
MIGRATION_DATABASE_URL=postgresql://postgres:local-only@127.0.0.1:5433/bros_cafe
DATABASE_URL=postgresql://bros_app:local-only@127.0.0.1:5433/bros_cafe
```

The app must use the limited `bros_app` login. The server refuses to work with an administrator login.

**Fill the database, build and start**

```powershell
npm run db:migrate
npm run setup:outlet -- --apply
npm run import:menu -- --apply
npm run build:functions
npm run build:frontend
npm run emulators:start
```

Keep that window open. In a second window:

```powershell
npm run provision:dev-accounts
npm run check:roles
```

The first command makes four test accounts and writes their passwords to `.dev-accounts.local`.
The second tries every address as every role and must end with PASS.

**Open the app**

- `http://127.0.0.1:5000` shows the built app. After a frontend change, run `npm run build:frontend`.
- For frontend work use `npm run dev --prefix frontend` and open the address it prints. Changes show
  at once, and `/api` is passed on to the local backend. The emulators must be running.
- After a change in `functions/src`, run `npm run build:functions`.

Stop the emulators with `Ctrl+C` **once** and wait, or the test accounts are lost. If they are, run
`provision:dev-accounts` again.

## 3. Where things are

| Path | What it is |
| --- | --- |
| `frontend/src/App.tsx` | All pages, the API helper (`apiFetch`, `useApi`) and the types of the answers |
| `frontend/src/index.css` | All styling: plain class names and a few colours. Tailwind 4 is installed |
| `frontend/src/lib/` | Small tested helpers: money, kitchen, menu, reports, navigation by role |
| `functions/src/index.ts` | The backend: one Firebase Function named `api` |
| `functions/src/authorization.ts` | Who may do what. The single list of roles and permissions |
| `functions/src/domain.ts` | Input checks and business rules |
| `migrations/` | Database changes, in order |
| `data/menu.csv`, `data/addons.csv` | **Sample** menu. The final one comes from the client |
| `web/` | The built frontend. Never edit it by hand |

Stack: React 19, TypeScript, Vite, React Router 7, Tailwind 4, Firebase Auth, Functions and Hosting,
PostgreSQL (Neon online).

## 4. The backend addresses

This list matches the code. **Do not build from `09_API_CONTRACT.md`**: it is an early plan with
addresses that do not exist.

Every address starts with `/api` and needs the header `Authorization: Bearer <Firebase ID token>`.
`apiFetch` adds it. Bodies and answers are JSON. Every id is a UUID.

| Method and address | Body | Main answer |
| --- | --- | --- |
| GET `/me` | | `user`, `memberships` (always one), `permissions` |
| GET `/menu` | | `categories[]` with `items[]` and their `addons[]` |
| POST `/menu/items` | `name, description, priceMinor, diet` and `categoryId` **or** `categoryName` | `id` |
| PATCH `/menu/items/:id` | the same form plus `version`, or `{ status, from }` | `id` |
| PATCH `/menu/categories/:id` | `name` | `id` |
| GET `/menu/addons` | | `addons[]` |
| POST `/menu/addons` | `name, priceMinor, categoryIds[], itemIds[]` | `id` |
| PATCH `/menu/addons/:id` | the same form plus `version`, or `{ active }` | `id` |
| GET `/tables` | | `tables[]` |
| PATCH `/tables/:id` | `status` | `id, status` |
| POST `/quotes` | `lines[]: { itemId, quantity, addonIds[] }` | `quoteId, expiresAt, subtotalMinor, taxMinor, totalMinor` |
| POST `/orders` | `quoteId, channel`, and `tableId` for `DINE_IN` only | `id, orderNumber, tableLabel` |
| GET `/orders` | | `orders[]`, the latest 100 |
| GET `/orders/:id` | | `order` with `items`, `payments` and `cafe` |
| POST `/orders/:id/tenders` | `tenderType, amountMinor, idempotencyKey` | `settledMinor` |
| POST `/orders/:id/tenders/:paymentId/undo` | `reason` | `orderId` |
| POST `/orders/:id/cancel` | `reason, returnedMinor` | `orderId` |
| GET `/cash-collection` | | `orders[]` that are not fully paid |
| GET `/kds/tickets` | | `tickets[]` of today. A cashier gets no `id` or waiting time |
| POST `/kds/tickets/:id/transitions` | `status` | `id, status` |
| GET `/reports/summary?day=2026-12-23` | | `summary`. Without `day` it is today |
| GET `/audit` | | `events[]` |

Allowed values:

- `channel`: `DINE_IN`, `TAKEAWAY`
- `tenderType`: the app uses `CASH` and `UPI`. `CARD` and `EXTERNAL` are accepted too
- `diet`: `VEG`, `NON_VEG`. `null` means "Not marked", and a new item cannot use it
- menu item `status`: `AVAILABLE`, `SOLD_OUT`, `PAUSED` (shown as "Hidden")
- table `status`: `AVAILABLE`, `OCCUPIED`, `NEEDS_CLEANING`, `OUT_OF_SERVICE`
- kitchen, one step at a time: `NEW` → `ACCEPTED` → `PREPARING` → `READY` → `SERVED`

An error looks like `{ "error": { "code": "QUOTE_EXPIRED", "request_id": "..." } }`. The code tells
the screen what to say. `CHANGED` means that somebody else saved first. After a status of 500 or
higher, or no answer at all, nobody knows yet whether it was saved: see rules 3 and 4 below.

## 5. Rules a redesign must keep

You are free to change the look, the layout and the file structure. These behaviours protect the
café's money and orders:

1. **Money is whole paise.** ₹119 is `11900`. The names end in `Minor` or `_minor`. Never use decimals.
2. **The server decides the price.** Ask for a quote, show its total, then send only its `quoteId`.
3. **After an unclear answer, keep the same quote.** One quote can become only one order, so a retry
   is safe. A new quote after a lost answer can send the order twice. See `placeOrder`.
4. **Use the same `idempotencyKey` for a payment** until the page shows what was saved. See `OrderPage`.
5. **Never show 0 or an empty list when loading failed.** Say that it could not be loaded.
6. **The kitchen screen must say when it has stopped updating**, and must still ring for new and
   cancelled orders.
7. **UPI is not verified by the app.** Keep the words "recorded by staff".
8. **Veg and non-veg need a text label**, not only a colour. Show "Not marked" when it is not known.
9. **Hiding a button is not security.** The server checks each role. A new address needs a line in
   `STAFF_ENDPOINTS` and a permission, or it is refused.
10. **Never delete orders, payments, items or history.** Items are hidden instead.
11. **Never edit a file in `migrations/` that has already been applied.** Add `011_...sql`, with
    `GRANT` lines for `bros_app` when it makes a table.

Also keep keyboard use, visible focus and large touch targets. The kitchen uses a tablet, the staff
use phones, and the bill prints at 80 mm.

**Small problems we already know about**, all in `App.tsx`:

- After signing in, the page can stay on "Checking your staff access…" forever if the server does not
  answer. The request to `/api/me` in `App` has no time limit. Add one, with a way to try again.
- `apiFetch` has no time limit of its own. Only the kitchen screen, Overview and Reports set one.
- Orders and Audit log show an empty list when loading failed, which breaks rule 5.
- There is no favicon.

The first pages after a start can take more than 10 seconds and may say "could not be loaded". Reload them.

On your own computer, the local test server starts one helper program (about 120 MB) for each request
that arrives at the same moment. With many windows open it can fill the memory and stop answering. Close
some windows and restart it.

## 6. Which documents to trust

1. This file and the code.
2. [DECISIONS_LOG.md](DECISIONS_LOG.md): what the owner decided and why.
3. `.planning/phases/`: the agreed design of the kitchen screen, reports and menu editor.
4. [LOCAL_RUN_GUIDE.md](LOCAL_RUN_GUIDE.md): the owner's own setup, which uses Neon.

The numbered documents 01 to 21 describe a much bigger future product (changing prices, loyalty,
offline use, Razorpay). **They are not the task now.** There is no GST and no online payment for now.

## 7. Customer ordering by QR code (after opening day)

Agreed with the owner: a guest scans the code on the table, sees the menu, orders, and pays at the
counter. The kitchen starts **only after staff accept** the order.

The page `PublicQRPage` and the addresses `GET /public/menu` and `POST /public/quotes` are an early
demo. It shows a fixed table name, has no add-ons and cannot send an order. Still needed:

- a secret code for each table that the server checks and staff can replace (`qr_tokens` table exists,
  the server part does not)
- an address where a guest sends an order, with limits against misuse
- a "waiting for staff" step before the kitchen sees it, on the staff side too
- the guest page itself, made for phones

Keep `PUBLIC_QR_ROUTES_ENABLED` and `VITE_PUBLIC_QR_ROUTES_ENABLED` off until all of this works.

## 8. Going online

Agree on this with the owner before you start. The proposed plan is in
`.planning/phases/08-opening-day-walkthrough/08-CONTEXT.md`, and the test shift is in
[PRACTICE_DAY.md](PRACTICE_DAY.md). The owner has not approved it yet, and nothing in it is built.

What stops the app from running online today, on purpose:

| File | What it does now | What it needs |
| --- | --- | --- |
| `functions/src/index.ts`, near the top | Refuses to start outside the local emulators | Also allow the one live project, by name |
| `functions/src/database.ts` | Reads the database address from the root `.env` | Read it from Google's secret store when online |
| `frontend/src/lib/firebase.ts` | Always uses the local test sign-in | Live settings for the live build, without the emulator |
| `firebase.json`, `api` in `functions/src/index.ts` | Default region `us-central1`, no limits | A region near Mumbai, close to the database, and a limit on servers |
| `scripts/seed-dev-accounts.mjs` | Makes test accounts only | A way to add the four real staff members |
| `App.tsx` | Says "emulator" and "Local demo environment", shows empty pages | Real wording, empty pages hidden, "Forgot password?" |
| `functions/package.json` | Node 22 | Check which version Firebase supports |

The owner opens the Firebase and Neon accounts, adds the payment card and types the secrets. The live
app gets its own Firebase project and its own database. Test data never goes there.

## 9. Checks before you hand work back

```powershell
npm run lint:frontend
npm run test:frontend
npm test --prefix functions
npm run test:scripts
npm run check:roles
```

`check:roles` needs the app running. Then go through [TRY_THE_APP.md](TRY_THE_APP.md) by hand.

The database tests need a second database. With the local one from section 2:

```powershell
docker exec bros-cafe-db createdb -U postgres bros_cafe_test
docker exec bros-cafe-db psql -U postgres -d bros_cafe_test -v ON_ERROR_STOP=1 -f /setup/roles/runtime_role.sql -f /setup/set_environment_marker.sql
docker exec bros-cafe-db psql -U postgres -d bros_cafe_test -c "UPDATE app_meta.branch_config SET environment = 'test'"
```

Add to `.env`:

```text
TEST_MIGRATION_DATABASE_URL=postgresql://postgres:local-only@127.0.0.1:5433/bros_cafe_test
TEST_DATABASE_URL=postgresql://bros_app:local-only@127.0.0.1:5433/bros_cafe_test
```

```powershell
npm run db:migrate:test
$env:ALLOW_DB_TESTS = '1'; npm run test:db --prefix functions
```

## 10. Still to come from the owner

- the final menu with prices, sizes and veg or non-veg. Sizes are **not** supported yet
- address, phone and the 14-digit FSSAI number for the bill (`scripts/setup-outlet.mjs`)
- each staff member's role and email
- which tablet, phones and printer the café has. None of them has been tried with the app yet

## 11. Secrets

This package contains no real passwords, and none are needed to run it. Never commit `.env` or
`.dev-accounts.local`, and never send a database address or password by chat or email.
