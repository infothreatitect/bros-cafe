---
phase: 06-daily-summary
plan: 01
subsystem: reports
tags: [reports, react, postgres]
requires: [05-kitchen-screen]
provides:
  - "One café day's money, orders and things to check from GET /reports/summary?day="
  - "The time a payment was undone (payment_allocations.undone_at)"
  - "An Overview page for all four roles"
affects: [08-opening-day-walkthrough]
key-files:
  created: [migrations/009_payment_undone_at.sql, frontend/src/lib/report.ts, frontend/src/lib/report.test.ts]
  modified: [functions/src/domain.ts, functions/src/index.ts, frontend/src/App.tsx, frontend/src/index.css, frontend/src/lib/kitchen.ts]
key-decisions:
  - "Totals are worked out from the recorded payments each time, never saved"
  - "Money counts on the café day it moved"
requirements-completed: [REPORT]
completed: 2026-12-23
---

# Phase 6 Plan 1: Daily summary summary

**Reports shows one café day's orders and money by payment type, and Overview works for every role.**

- All of 06-CONTEXT.md (D-01 to D-15) is built.
- Migration 009 is on both Neon branches.

## Not checked

- A real day of trade, with the drawer counted against the page (Phase 8).

## Good to know

- Overview shows the numbers from the moment it was opened. Reports shows its loading time and has a Refresh button.
