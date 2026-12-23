# Phase 5: Kitchen screen - Context

**Gathered:** 2026-12-23
**Status:** Waiting for the owner's approval

<domain>
## Phase Boundary

The kitchen tablet shows what to cook, in the right order, without anyone pressing Refresh. The cashier's read-only kitchen page gets the same updates.

</domain>

<decisions>
## Implementation Decisions

### Already agreed by the owner
- **D-01:** The screen refreshes every 5 seconds.
- **D-02:** Steps stay New, Accepted, Preparing, Ready, Handed over. The database already stores the last one as `SERVED`, so no migration is needed.
- **D-03:** Only the current café day is shown. Kitchen staff cannot cancel. Cashiers only look.

### What the kitchen sees
- **D-04:** One grid, longest-waiting order first. New orders join at the end, so cards do not jump while someone is tapping.
- **D-05:** Each card shows the order number, table or takeaway, how many minutes it has waited, items, add-ons and one big button for the next step. Text is large enough to read from arm's length.
- **D-06:** After 15 minutes an order that is not ready says "Late" in words, not only in colour. The server works out the minutes, so a wrong tablet clock does not matter.
- **D-07:** Handed-over orders leave the grid. A cancelled order stays 10 minutes marked "Cancelled", then leaves too. Both stay in a closed "Finished today" list at the bottom.
- **D-08:** The heading counts what is left, such as "3 to cook, 1 ready".

### New orders and lost connection
- **D-09:** A short sound plays when a new order arrives or an accepted order is cancelled. Browsers allow sound only after a tap, so the page has a "Turn on sound" button.
- **D-10:** If two updates in a row fail, a clear bar says "Not updating since 1:42 pm. Check the internet." The last orders stay visible and it recovers by itself.

### Safe tapping
- **D-11:** A button is off while its step is being saved, and for half a second after the card changes, so a double tap cannot skip a step.
- **D-12:** If another screen already moved the order, the page says so and shows the latest state. A slow, older update never replaces a newer one.

### Cashier page
- **D-13:** The same page without step buttons, sound or waiting time, because cashiers get only the fields agreed earlier.

### Claude's Discretion
- Updates pause while the page is hidden and start again at once when it is opened.
- The two kitchen pages in `App.tsx` become one component.

</decisions>

<approaches>
## Approaches

1. **Ask every 5 seconds (chosen).** Simple, already agreed, and it recovers by itself after a lost connection.
2. A live connection that pushes orders. About 5 seconds faster, but it needs another service and more that can fail.
3. Only automatic refresh, order and hiding finished orders. Smallest, but a busy kitchen can miss a silent new order.

</approaches>

<canonical_refs>
## Canonical References

- `docs/DECISIONS_LOG.md`: kitchen steps, refresh time, cancel rules, cashier fields
- `docs/05_ORDER_POS_KDS_QR.md` section 4: what a kitchen screen must do
- `AGENT_RULES.md`: rules for the coding agent

</canonical_refs>

<code_context>
## Existing Code Insights

- `frontend/src/App.tsx`: `KDSPage`, `CashierKitchenPage`, `KitchenItems`, `kitchenStatusLabels`, `placeLabel`
- `functions/src/index.ts`: `handleKds` (two queries, newest first today) and `handleKdsTransition` (locks the order first; no change needed)
- `functions/src/domain.ts`: `isAllowedKitchenTransition`

</code_context>

<deferred>
## Deferred Ideas

- A note on an order, such as "no onion". The database can store it, but the POS has no box for it. Owner to decide.
- Going back a step after a wrong tap, ticking off single items, and changing the 15 minutes from a settings page.
- Keeping the tablet awake is a setting on the tablet, to be done in Phase 8.

</deferred>

---

*Phase: 05-kitchen-screen*
