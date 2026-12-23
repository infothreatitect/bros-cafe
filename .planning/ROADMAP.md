# Roadmap: The Food Exchange - By Bros

## Overview

M1 to M4 were finished before GSD was added, so the phases here start at 5 and keep the same numbers (M5 is Phase 5).

## Phases

- [x] **Phase 5: Kitchen screen** - The kitchen sees orders by itself, in the right order, and knows when the screen stops updating
- [x] **Phase 6: Daily summary** - The owner sees the day's orders and money
- [x] **Phase 7: Menu editor** - Managers change the menu without a file
- [ ] **Phase 8: Opening-day walkthrough** - A full practice day on the real devices

## Phase Details

### Phase 5: Kitchen screen
**Goal**: Kitchen staff can cook from the tablet through a rush without pressing Refresh
**Depends on**: Nothing (M4 is done)
**Success Criteria** (what must be TRUE):
  1. A new or cancelled order appears within about 5 seconds, without a tap
  2. Orders waiting longest come first, and finished orders leave the screen
  3. The screen says clearly when it has stopped updating
**Canonical refs**: docs/DECISIONS_LOG.md, docs/05_ORDER_POS_KDS_QR.md
**Plans**: 1 plan
- [x] 05-01: Kitchen list, kitchen page, sound and lost-connection bar

### Phase 6: Daily summary
**Goal**: The owner sees each café day's orders and money by payment type
**Depends on**: Phase 5
**Success Criteria** (what must be TRUE):
  1. Totals match the recorded payments for a café day that starts at 4 AM
  2. The Overview page works for cashiers and kitchen staff, without sales figures
**Plans**: 1 plan

### Phase 7: Menu editor
**Goal**: Managers add, change and hide menu items in the app
**Depends on**: Phase 5
**Success Criteria** (what must be TRUE):
  1. A price change reaches the POS and never changes an old order
**Plans**: 1 plan, done

### Phase 8: Opening-day walkthrough
**Goal**: Staff finish a full practice day on the real tablet, phones and printer
**Depends on**: Phase 7
**Success Criteria** (what must be TRUE):
  1. The app runs online, and only the café's own staff can sign in
  2. A practice day runs from first order to daily summary with no wrong totals
**Plans**: 2 plans
- [ ] 08-01: Put the app online
- [ ] 08-02: Practice day on the real devices
