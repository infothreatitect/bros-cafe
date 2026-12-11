# 06 — Payments, Billing, Tax and Reconciliation

## 1. Payment model

Treat an order and its payment as separate records. An order can exist while payment is pending or failed; a payment attempt can be retried without creating a duplicate order.

Payment methods in scope:
- Cash recorded at POS.
- UPI/card or another payment handled externally by staff and recorded as an external tender, if the café supports it.
- Integrated online payment gateway for QR checkout during the initial pilot (provider not yet selected).

Do not store card PAN, CVV, UPI PIN, gateway secret or other sensitive payment credentials in the app. Use the gateway's hosted/approved checkout components as appropriate.

## 2. Payment states

Suggested: `CREATED`, `PENDING`, `AUTHORIZED`, `CAPTURED`, `FAILED`, `CANCELLED`, `PARTIALLY_REFUNDED`, `REFUNDED`, `REQUIRES_RECONCILIATION`.

Allowed transitions depend on the gateway's documented behavior. State changes must be validated and idempotent; a late event cannot regress `CAPTURED` to `PENDING` or undo a refund.

## 3. Gateway integration contract

- Backend creates a payment attempt using a server-calculated payable total.
- Persist provider order/payment IDs and an internal idempotency key before exposing checkout to the client.
- Use the provider's supported signature verification and webhook authentication.
- Handle duplicate, delayed and out-of-order webhooks; persist event IDs and processing state.
- Do not trust a client redirect or a front-end “payment successful” message.
- Amount, currency, internal order reference and provider reference must match expectations before capture/confirmation.
- Reconcile provider settlement reports with internal captured payments.
- Refunds initiated from the server and tracked through provider-confirmed status.
- Retry policies must avoid duplicate payment creation/capture. Unknown payment status moves to a reconciliation queue rather than assuming success or failure.

**Provider choice remains open.** Keep a small provider adapter boundary so payment provider can be changed without contaminating order/pricing logic. Before production, select provider based on merchant onboarding, UPI/card needs, fees, webhook reliability, refunds, settlement reporting and supported platforms.

## 4. Counter payments

A cashier records amount, tender type, reference if relevant, operator and timestamp. For external UPI/card machines, “recorded as paid” must mean staff has observed successful completion on that actual provider/terminal. This record is not equivalent to an integrated verified gateway transaction.

If an offline POS records a tender, mark it as locally recorded/unreconciled until sync. Never make the offline UI imply an online provider has verified a payment.

## 5. Amount calculation order

Recommended calculation pipeline:

1. Resolve valid item, modifiers, quantity and current/locked unit menu price.
2. Calculate line subtotal using integer minor units.
3. Apply permitted item/order discounts according to a single documented stacking policy.
4. Calculate applicable taxes from versioned outlet/item tax configuration.
5. Calculate total payable.
6. Persist full immutable price/tax/discount snapshot on order lines and order.
7. Create gateway payment amount from the persisted authoritative total.

A code path must not calculate the customer display amount differently from the final order amount. Document whether a discount is applied before tax based on the configured tax/accounting treatment; confirm with the café's CA.

## 6. India GST and consumer-price display

- Do not hardcode one GST rate globally. Store outlet tax registration/status, applicable restaurant category and item/order tax configuration as validated by the café's CA.
- Government GST Council material describes restaurant services including cafés and takeaway, and the familiar standalone-restaurant treatment is not universal to every possible establishment. Validate current rates and eligibility at launch.
- The CCPA's 25 March 2026 advisory on LPG/fuel-type charges says the menu price should be final except applicable taxes and prohibits automatically added mandatory fuel/operating-cost charges. It is not a full legal ruling on all possible dynamic-pricing implementations; obtain specific advice on the proposed customer-facing design.
- Never add a default mandatory “fuel”, “platform”, “rush”, “dynamic pricing” or similar fee outside the disclosed menu price. If the dynamic engine changes price, it changes the visible item's menu price before the customer confirms; it is not a hidden checkout surcharge.
- The quote and checkout show the item price, applicable tax, discounts and final payable total before confirmation. The bill must accurately reflect the configured tax treatment.
- Service-charge configuration should not automatically add a mandatory service charge; verify current CCPA guidance and applicable decisions before any optional feature is contemplated.
- Use an accountant-approved invoice number format, financial-year rules, business identity, GST details where applicable, tax breakdown and receipt retention policies.

## 7. Invoice numbering and offline receipt

Decision required before live pilot. Invoice numbers must be unique and compliant with the café's applicable recordkeeping requirements. Offline POS cannot obtain a server-generated number while disconnected. Options to review with the CA:

1. Disable final tax invoice issuance offline and issue a provisional receipt, then issue a compliant final document after sync; or
2. Pre-allocate controlled device-specific number ranges and reconcile unused numbers; or
3. Add a local outlet server that allocates a sequence.

Do not implement invoice numbering as a simple global counter in a browser. Do not silently renumber a receipt already given to a customer.

## 8. Reconciliation views

At minimum, daily reconciliation should list:
- Orders by state/channel.
- Captured/failed/pending payments and provider references.
- Counter tender totals by type.
- Refunds/voids/discounts and approver.
- Orders with no matching payment, payments with no matching order, amount mismatches, duplicate webhook events and offline-sync conflicts.
- Expected vs. actual gateway settlement once provider reports are available.

## 9. Payment release gate

Do not enable online checkout in production until sandbox tests verify success, failure, timeout, retry, duplicate callback, delayed callback, refund, partial refund if supported, mismatched amount, invalid signature and connectivity loss. Always verify captured amounts against backend-owned order totals.


## 10. Owner-confirmed decisions (Q15, Q17–Q21)

### Provider selection

Keep a provider adapter boundary. The live gateway is intentionally **not yet selected**: verify the pilot café's merchant onboarding eligibility, preference, supported payment methods, refund operations, settlements/reports, webhook security and sandbox first. Do not place provider secrets in source control or frontend bundles.

### GST and customer-facing amounts

Configure tax per outlet only after the café's accountant/CA approves registration/classification, rate and rounding. Customer must see the payable total and tax treatment before confirmation, and receipt/invoice must show the applicable tax breakdown. Do not hardcode one GST rate for all cafés.

### Discounts

MVP permits one manager-authorised fixed or percentage discount per item or order, with reason and actor. Do not stack coupons/discounts. Calculate the discount using the effective pre-tax menu amount as the documented reference, then apply approved tax treatment. The price floor/margin guard must reject impermissible outcomes. Loyalty stacking and order-level discount allocation over multiple lines require explicit tests before release.

### Offline receipts and invoices

Do not issue a legally final tax invoice while offline unless the CA approves a compliant process. Depending on the café's approved policy, use a clearly labelled provisional receipt and later reconciliation or block the transaction. **This exact policy remains an implementation gate**; do not silently choose invoice numbering behavior in code.

### Payment state and mixed tenders

Owner selected multiple tenders per order in MVP. Model each tender as its own allocation/attempt with amount, type, state, external/provider reference and timestamps. A order can be fully settled only when settled allocations equal the amount due; they must never exceed the remaining balance. A gateway allocation counts only after provider verification. Unknown outcomes are reconciled with provider status before retrying. Deduplicate webhooks and handle late success without duplicate orders/tickets.

For refunds, each refund must reference the original payment/tender allocation and cannot exceed that allocation's captured/settled amount. Mixed-tender refund allocation and the exact handling of a failed/pending tender are open implementation details to decide before live payment. Full refunds are in the MVP only when supported by the selected provider and approval workflow; partial/item-level refunds remain out of scope by default.

### Required release gates

- Choose provider and verify merchant access and sandbox configuration.
- CA approves GST/tax profile, tax-rounding method, invoice fields/numbering and offline receipt policy.
- Test mixed tenders, amount over-settlement rejection, pending/failed tender states, unknown provider status, duplicate/out-of-order webhooks, refunds, daily settlement reports and reconciliation ownership.
