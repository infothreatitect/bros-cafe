# The Food Exchange - By Bros

## What This Is

The ordering and counter app for one café in Virar, Mumbai: 7 tables, 4 staff, about 50 to 60 orders a day. Staff take orders, the kitchen cooks from a tablet, and the counter records cash or UPI and prints the bill.

## Core Value

Every order reaches the kitchen and is paid correctly, with no lost or doubled orders.

## Requirements

### Validated

- ✓ Staff login and four roles, menu, add-ons, tables, daily order numbers, payments, cancelling and the printed bill (M1 to M4). Details: `PROJECT_STATUS.md`

### Active

- [ ] KDS: a kitchen screen staff can rely on during a rush
- [ ] Daily sales summary
- [ ] Menu editing by staff
- [ ] Opening-day walkthrough

### Out of Scope

- Razorpay, GST invoices, loyalty and dynamic pricing: after opening day
- Customer QR ordering: after the opening-day basics

## Constraints

- **Timeline**: opening-day basics by about 30 December 2026. The café opens in the 2nd or 3rd week of January 2027.
- **Git**: finished work goes to its own branch. `main` changes only when the owner agrees.
- **Database**: never edit a migration that was applied (001 to 008).

## Where the rules live

These files stay the source of truth. This folder points to them and does not copy them.

- `AGENT_RULES.md`: rules for the coding agent
- `docs/DECISIONS_LOG.md`: every decision the owner agreed
- `PROJECT_STATUS.md`: what is done and what is next
- `docs/LOCAL_RUN_GUIDE.md`: how to run the app

---
*Last updated: 2026-12-23 when GSD was added*
