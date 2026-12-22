# Tables and daily order numbers

Approved by the owner on 2026-12-23.

**Why:** staff must always know which food goes to which table, and need a short number to call out.

## What it does

- The cashier chooses **Table** (1 to 7) or **Takeaway** before placing an order. One button, "Place order".
- Placing an order marks the table busy. Staff press "Clear table" when the guests leave.
- A busy table can order again. Each order has its own number and bill.
- Kitchen and order screens show "Table 4" or "Takeaway" next to the number.
- Numbers run #001, #002 and restart at 4 AM café time. An order at 1 AM belongs to the day before.
- Two orders placed together never share a number.

**Not included:** joining tables, moving an order to another table, one bill for several orders.

## Approaches

1. **The database keeps one counter per outlet and day (chosen).** Orders wait their turn for a moment, so numbers cannot repeat, and a failed order leaves no gap.
2. Count today's orders and add one. Less to build, but two orders at the same moment could get the same number.
3. A plain database sequence. Safe, but it leaves gaps and needs a daily reset job.

## Calls made while designing

- The 4 AM start is stored per outlet, so the daily summary can use the same value and it can be changed.
- If a price changed since the menu was loaded, the new total is shown and the cashier presses "Place order" again.
- Pressing twice, or retrying after a lost connection, returns the same order instead of making a second one.
- Because numbers repeat on other days, the order and cash lists also show the day.
- The server refuses a dine-in order without a table, a takeaway order with one, and a table that is out of service or belongs to another outlet.
