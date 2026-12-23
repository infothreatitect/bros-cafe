# Phase 6: Daily summary - Context

**Gathered:** 2026-12-23
**Status:** Approved by the owner on 2026-12-23

<domain>
## Phase Boundary

The owner and the outlet manager can close the day: how much was sold, how much came in as cash and UPI, and what needs a second look. The Overview page works for all four roles.

</domain>

<decisions>
## Implementation Decisions

### Already agreed by the owner
- **D-01:** A café day starts at 4 AM. Order numbers already use the same day.
- **D-02:** Only the business owner and the outlet manager see sales figures. Cashiers and kitchen staff never do.
- **D-03:** UPI is recorded by staff and not checked by a gateway, and the page says so.

### Reports page: one café day
- **D-04:** It opens on today and can go back to any earlier day. For today it says "So far" with the time it was loaded, and has a Refresh button.
- **D-05:** Money table with one row each for Cash and UPI, and for Card or Other only when used. Columns: Taken, Undone or returned, Kept. A total row below.
- **D-06:** Money counts on the café day it moved. A payment counts on the day it was recorded, and an undone or returned payment counts on the day that happened. So the money of a finished day never changes later.
- **D-07:** Orders of the day: how many, their total value, how much is still unpaid, and how many were cancelled. These follow the day the order was placed, so cancelling an old order does change that day's order figures.
- **D-08:** When every order was placed and paid on the same day, order value = money kept + unpaid.
- **D-09:** The page shows the cash kept, with the words "Add the change you started the day with. That is what should be in the drawer."

### Things to check
- **D-10:** A list of that day's cancelled orders, undone payments and unpaid orders. Each line has the amount and opens the order. Cancelled and undone lines also show the time, the reason and who did it (their sign-in email, because no names are stored).
- **D-11:** A day with nothing to check says so.

### Overview page
- **D-12:** All four roles see today's orders, how many to cook and how many ready. These come from the kitchen list, which every role may already read and which holds no prices.
- **D-13:** Owner, manager and cashier also see the number of unpaid orders and the latest orders. Owner and manager also see the money kept today, which opens Reports.
- **D-14:** A figure that could not be loaded says so. It never shows 0 instead.

### Removed, because it is not real or is a repeat
- **D-15:** The "Operations pulse" chart on Reports (its bars are made up), the "Live" button on Overview (it does nothing), and "Featured prices" on Overview (the Menu page has them).

### Claude's Discretion
- Migration 009 adds `payment_allocations.undone_at`, filled in by undo and cancel, because today the database does not store on the payment when it was undone. Existing undone payments get their time from the audit log.
- `GET /reports/summary` takes an optional `day` and replaces the "last 24 hours" figures.
- The list in D-10 reads the audit log, which cannot be edited.

</decisions>

<approaches>
## Approaches

1. **Work the totals out from the recorded payments each time (chosen).** One source of truth, nothing to close or forget, and about 60 orders a day is very little work for the database.
2. A "Close the day" button that saves the totals. Useful for an accountant later, but if someone forgets to press it there is no summary.
3. Count money on the day the order was placed. No migration needed, but returning money the next day would change yesterday's total after the drawer was counted.

</approaches>

<checks>
## Must be proven before it is done

- Totals equal the recorded payments: part payments, both payment types on one order, undone payments, cancelled paid orders.
- 3:59 AM and 4:00 AM fall on different days.
- Money returned the next day leaves yesterday's money unchanged and shows on today.
- Cashiers and kitchen staff get no sales figures from the server, not only from the screen.
- Another outlet's money is never counted.

</checks>

<canonical_refs>
## Canonical References

- `docs/DECISIONS_LOG.md`: 4 AM cutoff, who sees reports, UPI wording
- `docs/06_PAYMENTS_BILLING_TAX.md` section 8: what a daily check should list
- `AGENT_RULES.md`: rules for the coding agent

</canonical_refs>

<code_context>
## Existing Code Insights

- `functions/src/index.ts`: `handleReportSummary` uses the last 24 hours and counts only fully paid orders, so part payments are missing. `handleTenderUndo` and `handleOrderCancel` undo payments and write the audit log.
- `migrations/007`: `outlet_business_day(outlet, moment)` already gives the café day of any moment.
- `frontend/src/App.tsx`: `ReportsPage`, `OverviewPage` (asks for sales first, so one refusal empties the page for cashiers and kitchen staff), `MetricCard`, `formatMoney`, `formatDay`.
- `frontend/src/lib/kitchen.ts`: the kitchen list and its counts.

</code_context>

<deferred>
## Deferred Ideas

- Typing in the counted cash and saving the difference. Owner to decide.
- Best-selling items, week and month totals, charts, printing or a file for the accountant.
- Tax totals: there is no GST for now.
- Matching UPI with the bank: comes with Razorpay.

</deferred>

---

*Phase: 06-daily-summary*
