---
phase: 05-kitchen-screen
plan: 01
subsystem: kitchen
tags: [kds, react, postgres, web-audio]
requires: []
provides:
  - "Kitchen list sorted by the server, with waiting minutes and finished orders marked"
  - "One kitchen page that updates by itself, for kitchen staff and cashiers"
affects: [06-daily-summary, 08-opening-day-walkthrough]
key-files:
  created: [frontend/src/lib/kitchen.ts, frontend/src/lib/kitchen.test.ts]
  modified: [functions/src/domain.ts, functions/src/index.ts, frontend/src/App.tsx, frontend/src/index.css]
key-decisions:
  - "The page asks every 5 seconds instead of keeping a connection open"
  - "The sound is made by the browser, so there is no sound file"
requirements-completed: [KDS]
completed: 2026-12-23
---

# Phase 5 Plan 1: Kitchen screen summary

**The kitchen page updates by itself every 5 seconds, shows the longest wait first, rings for new orders and says when it has stopped updating.**

- All of 05-CONTEXT.md (D-01 to D-13) is built. No migration was needed.
- The two kitchen pages are now one component, and the two kitchen queries are now one.
- Found in review and fixed: buttons did not rest when a card came in ahead of the others, and an old message never went away. A message now leaves after 15 seconds.

## Not checked

- The café's real tablet and its loudspeaker (Phase 8).
- The cost of asking the Neon database all day.
