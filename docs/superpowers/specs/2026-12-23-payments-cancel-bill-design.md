# Payments, cancelling and the printed bill

Approved by the owner on 2026-12-23.

**Why:** the counter must record how each order was paid, undo mistakes safely, and hand the guest a bill.

## What it does

- Tapping an order in Orders or Payments opens one page with its items, payments and actions. After placing an order, POS offers "Take payment", which opens the same page.
- **Payment:** cashier, manager and owner, before or after the food is served. The full amount is filled in. A smaller amount can be recorded, so one order can be part cash and part UPI. UPI is marked "recorded by staff, NOT verified by a gateway".
- **Cancel:** cashier, manager or owner before the kitchen accepts. After that, or once money was taken, only manager or owner, with a reason. If money was taken they confirm the exact amount handed back.
- **Undo a payment:** manager or owner, with a reason, for example when cash was pressed instead of UPI.
- Cancelled orders and undone payments are kept and shown. The kitchen sees "Cancelled" on the ticket.
- **Bill:** prints from the browser on receipt or normal paper. A plain bill with no GST.

**Not included:** Razorpay, discounts, refunding part of an order, cancelling one item, working out change, and live updates in the kitchen (next piece).

## Approaches

1. **One order page with every action (chosen).** Staff learn one place, and all three roles use the same screen.
2. Buttons on each list. Fewer taps, but the lists get crowded and cancelling is easy to press by mistake.
3. Full payments only. Slightly less work, but the owner asked for split payments (Q15).

## Calls made while designing

- An order is locked while it is paid, changed by the kitchen or cancelled, so two people cannot act on old information.
- Sending the same payment, undo or cancel twice counts once.
- Kitchen staff can no longer cancel. Every cancel goes through the rules above.
- The app may change only the state and undo reason of a saved payment, never its amount or type.
- Cancelling does not free the table. Staff still press "Clear table".
- Address, phone and FSSAI number are optional until the owner adds them in `scripts/setup-outlet.mjs`. A missing one is left off the bill.
