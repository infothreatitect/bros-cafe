# Payments, Cancelling and Bill Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Staff can take cash or UPI, cancel an order under clear rules, and print a bill.

**Architecture:** Migration 008 adds the bill details and reasons. Tender, undo and cancel share one helper that locks the order. One order page replaces the two payment screens.

**Tech Stack:** PostgreSQL, Firebase Functions (TypeScript), React.

**Spec:** `docs/superpowers/specs/2026-12-23-payments-cancel-bill-design.md`

## Global Constraints

- Never edit migrations 001-007. Try 008 on the temporary database first.
- Money is integer paise. Reasons are 1 to 200 characters.
- Label: "UPI — recorded by staff, NOT verified by a gateway".
- Touch targets at least 44 px. Status is always written in words.

## Review Focus

- Two people pay the same order at once: never more than the bill (Task 2).
- A payment reply is lost and the amount is changed before the retry: the first payment is shown, not a second one (Tasks 2 and 3).
- The kitchen accepts while the cashier cancels: one wins, with a clear message (Task 2).
- A payment arrives while a manager confirms a cancel: refused, because the amount handed back no longer matches (Task 2).
- Cancelled orders do not count as unpaid or as sales (Task 2).

### Task 1: Database

**Files:** create `migrations/008_payments_cancel_bill.sql`; modify `scripts/setup-outlet.mjs`, `scripts/verify-runtime-login.mjs`; test `functions/test/database.integration.cjs`.

**Produces:** `outlets.address`, `outlets.phone`, `outlets.fssai_number` (14 digits), `orders.cancel_reason`, `payment_allocations.undo_reason`; `bros_app` may update only `allocation_state` and `undo_reason`.

- [x] Failing tests: an undone payment needs a reason (23514); the app cannot change an amount (42501); a 13-digit FSSAI number is refused (23514).

### Task 2: Server

**Files:** modify `functions/src/domain.ts`, `functions/src/authorization.ts`, `functions/src/index.ts`, `scripts/check-roles.mjs`; tests beside them and a live run.

**Produces:** `cancelRefusal({ kitchenStatus, isManager, paidMinor, returnedMinor, reason }): string | null`; `GET /orders/{id}`; `POST /orders/{id}/tenders` (200 with the saved payment when repeated); `POST /orders/{id}/tenders/{paymentId}/undo {reason}`; `POST /orders/{id}/cancel {reason?, returnedMinor?}`.

- [x] Failing tests for the cancel rules, the permissions, and kitchen staff not cancelling.
- [x] Live: every line in Review Focus.

### Task 3: Screens

**Files:** modify `frontend/src/App.tsx`, `frontend/src/index.css`; create `frontend/src/lib/money.ts` with `parseRupees(text): number | null` and its test.

- [x] Order page, Payments list, links from Orders and POS, printed bill.
- [x] Check at phone and laptop sizes, with the keyboard, and print to PDF at 80 mm and A4.

### Task 4: Finish

- [x] All tests, lint, builds, role check, code review, notes, upload, then migrate Neon test and development.
