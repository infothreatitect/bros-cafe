# Tables and Daily Order Numbers Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Every staff order belongs to a table or is takeaway, and gets a number such as #001 that restarts at 4 AM.

**Architecture:** Migration 007 owns the business day and the numbering as SQL functions. `handleOrderCreate` calls them inside its existing transaction. The POS cart replaces its channel list with a table or takeaway choice.

**Tech Stack:** PostgreSQL, Firebase Functions (TypeScript), React.

**Spec:** `docs/superpowers/specs/2026-12-23-tables-order-numbers-design.md`

## Global Constraints

- Never edit migrations 001-006. Grant `bros_app` only what it needs.
- Labels: "Table 4", "Takeaway". Numbers: `#` plus at least three digits.
- Touch targets at least 44 px. Never colour alone: a busy table also says "Busy".

## Review Focus

- Double tap or retry after a lost reply: the same order comes back (Task 2).
- Several cashiers at once: all numbers differ (Tasks 1 and 2).
- More than 999 orders in a day: #1000, not a cut-off number (Task 1).
- The same number on two days: lists show the day (Tasks 2 and 3).
- A table taken out of service after the page loaded: refused with a clear message (Tasks 2 and 3).

### Task 1: Database

**Files:** create `migrations/007_tables_and_order_numbers.sql`; test `functions/test/database.integration.cjs`; modify `scripts/verify-runtime-login.mjs`.

**Produces:** `outlet_business_day(outlet uuid, moment timestamptz DEFAULT now()) RETURNS date`; `next_order_number(business uuid, outlet uuid) RETURNS TABLE (business_day date, order_number text)`; `orders.business_day date NOT NULL`; `outlets.day_starts_at time DEFAULT '04:00'`; channel `DINE_IN`.

- [x] Failing tests: 03:59 and 04:00 IST fall on different days; ten numbers taken at once are #001 to #010; after 999 comes #1000; a rolled-back order leaves no gap; dine-in without a table and takeaway with one are rejected (23514); the same number twice in a day is rejected (23505).
- [x] Run `test:db`, see them fail, write the migration, see them pass.

### Task 2: Server

**Files:** modify `functions/src/index.ts`, `functions/src/domain.ts`; test `functions/test/domain.test.cjs` and a live run.

**Consumes:** the two SQL functions. **Produces:** `POST /orders {quoteId, channel: 'DINE_IN'|'TAKEAWAY', tableId?}`; `table_label` and `business_day` on `/orders` and `/cash-collection`; `table_label` on `/kds/tickets`.

- [x] Failing test for `isOrderPlace(channel, tableId): boolean`.
- [x] Lock the quote first, then return the order if this quote already has one, then check expiry, then mark the table busy (409 `TABLE_UNAVAILABLE`).
- [x] Live: ten orders at once, the same order sent twice at once, wrong table, table out of service.

### Task 3: Screens

**Files:** modify `frontend/src/App.tsx`, `frontend/src/index.css`.

- [x] Native radio buttons for Table or Takeaway, then the tables. One "Place order" button, which says what is missing when no place is chosen.
- [x] The quote id makes a retry safe. Keep the quote until it expires or the cart changes.
- [x] Show the place on the overview, orders, payments and both kitchen screens, and the day on order and cash lists.
- [x] Check in a browser at phone and laptop sizes, with the keyboard, and with a changed price.

### Task 4: Finish

- [x] All tests, lint, builds, role check, code review, notes, upload, then migrate Neon test and development.
