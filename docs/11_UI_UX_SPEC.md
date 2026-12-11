# 11 — UI/UX Specification: Futuristic Staff UI, Clear Customer UX

## 1. Design principle

Use a futuristic, sci-fi visual language for the admin/POS analytics surfaces while keeping essential actions legible, calm and reliable. The customer QR flow should be visually related to the product but much simpler and faster. “Futuristic” must not mean low contrast, tiny type, excessive glow or constant motion.

## 2. Staff/admin visual direction

- High-contrast dark theme as the default dashboard theme.
- Neon accent colors used semantically: positive/demand reduction, negative/price increase, neutral/base state, warning/blocked state.
- Price ticker shows item name, base price, current price, change from base, demand state, last updated timestamp, active override badge and reason.
- Distinguish “price is rising/falling” from operational success/failure; use labels/icons, not color alone.
- Large readable numerals for money and order totals; use tabular numerals.
- Dense tables are acceptable for manager desktop views, but mobile views must reflow into cards or horizontally controlled tables.
- Motion: quick and subtle for state transition; do not rapidly flash prices or use animation that suggests gambling or creates urgency pressure.
- Provide reduced-motion support and keyboard-visible focus.

## 3. Required staff screens

1. **Live Market / Overview** — outlet selector, open orders, item demand states, price ticker, sales pace, pause-pricing control and connection indicator.
2. **POS** — category navigation, search, item variants, cart, server quote, payment mode, total, notes and receipt.
3. **Order Management** — filter orders by channel/status, customer/table, payment state and exceptions.
4. **KDS** — station filters, new tickets, elapsed time, item-level progress and ready/handoff controls.
5. **Menu Management** — base price, cost/floor, tax profile, availability, dynamic-pricing switch, category and modifier settings.
6. **Pricing Rules** — threshold configuration, base vs current price, allowed envelope preview, history chart, data quality and reason codes.
7. **Override Console** — select item/category/outlet, percent or fixed price, start/end, reason, bounds preview, confirmation and cancel.
8. **Tables & QR** — generate/revoke QR code, table status and print/export.
9. **CRM/Loyalty** — customer search by permitted fields, reward ledger, consent status; restrict access.
10. **Payments/Reconciliation** — pending/captured/failed/refunded, provider references and mismatches.
11. **Reports** — sales, contribution estimate, discount, pricing effect, QR conversion, order preparation and error metrics.
12. **Settings & Audit** — outlet/tax/payment/hardware configuration and searchable audit log.

## 4. Customer QR flow

- Mobile-first, one-column layout; visible outlet and table context.
- Menu categories and search; clear item name, description, allergens if provided, current price and availability.
- When price is dynamically adjusted, show a plain-language label such as “Current menu price” and optionally “5% below base due to quieter demand.” Final wording requires owner/legal review; avoid ambiguous “stock price” language that makes purchase price unclear.
- Show base/reference price or recent change only if tested and understandable; do not overcrowd every item.
- Cart shows locked quote expiry or clear refreshed-price state.
- Always show final payable total with applicable tax treatment before order confirmation.
- Expired quote: identify which price changed and require explicit confirmation; never silently refresh the payable amount.
- Checkout choices: pay online or pay at counter when allowed by the outlet.
- Confirmation includes order reference, table, current status and estimated time only if the system has a defensible estimate.
- Guest checkout; loyalty sign-up is optional and must not block checkout.
- Handle small screens, low-bandwidth connections, screen readers, large text and reduced motion.

## 5. Status and color semantics

Use labels plus color:
- `HIGH` demand / price moved upward: warm accent plus “High demand” label and exact effective price.
- `LOW` demand / price moved downward: green/teal accent plus “Lower demand” label.
- `NORMAL`: neutral.
- `OVERRIDE`: separate icon and “Manager override until HH:MM” label.
- `STALE/OFFLINE`: explicit amber/warning indicator and disabled server-dependent actions.
- `BLOCKED`: reason tooltip/detail such as “Price floor would be breached.”

Never rely only on red/green because of color-vision accessibility and because a lower price isn't always an operational success.

## 6. Interaction states every screen must support

- Loading/skeleton.
- Empty state with a useful next step.
- Error state with safe retry behavior.
- Permission denied.
- Stale data / reconnecting.
- Offline mode.
- Success confirmation.
- Conflict state requiring staff/customer choice.
- Disabled state with explanation.

## 7. Responsive requirements

- Customer ordering supports narrow mobile screens first.
- POS supports touch targets and tablet landscape; desktop keyboard use remains possible.
- KDS is optimised for the actual screen size discovered in pilot.
- Manager data views work on desktop and remain operable on mobile for urgent overrides/pause.
- Never require hover to access critical information.

## 8. Copy and trust

Avoid phrases like “bid now,” “crash,” “jackpot,” or fake scarcity. Use factual labels: current menu price, base menu price, demand level, change time, promotion expiry and price lock expiry. Do not promise that the price will remain indefinitely locked if only a five-minute quote is being offered.
