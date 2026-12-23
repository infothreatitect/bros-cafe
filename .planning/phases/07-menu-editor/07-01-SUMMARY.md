---
phase: 07-menu-editor
plan: 01
subsystem: menu
tags: [menu, react, postgres]
requires: [05-kitchen-screen]
provides:
  - "Adding, changing, hiding and showing items and add-ons on the Menu page"
  - "Rights for bros_app to change categories and add-ons (migration 010)"
affects: [08-opening-day-walkthrough]
key-files:
  created: [migrations/010_menu_editing.sql, frontend/src/lib/menu.ts, frontend/src/lib/menu.test.ts]
  modified: [functions/src/domain.ts, functions/src/authorization.ts, functions/src/index.ts, frontend/src/App.tsx, frontend/src/index.css, scripts/import-menu.mjs, scripts/lib/outlet-change.mjs]
key-decisions:
  - "Items are hidden, never deleted"
  - "The file import refuses to undo a change made in the app"
requirements-completed: [MENU-EDIT]
completed: 2026-12-23
---

# Phase 7 Plan 1: Menu editor summary

**The owner and manager change the menu in the app. The POS picks it up with the next order.**

- All of 07-CONTEXT.md (D-01 to D-16) is built.
- Migration 010 is on both Neon branches.

## Not checked

- The forms on the café's own tablet (Phase 8).

## Good to know

- A POS that stays open loads the menu again after each press of Place order. Until then it can show an old price, but it asks before charging a new one.
- An empty category is not shown on the Menu page. It can still be chosen for an item.
