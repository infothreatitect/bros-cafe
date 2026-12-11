# 12 — CRM and Loyalty MVP

## 1. Goals

Offer optional repeat-customer recognition without forcing account creation and without collecting unnecessary personal data. Keep the initial loyalty engine simple enough to audit and explain.

## 2. Customer identity

- Anonymous customers may browse, place QR orders and pay without creating a profile.
- Optional loyalty enrollment uses a verified identifier, recommended phone OTP through an appropriate provider, after the provider has been selected.
- Store only the minimum profile fields needed: customer ID, verified phone token/number if necessary, display name optional, account state, created/updated timestamps.
- Do not expose full phone numbers to kitchen staff or display them on KDS tickets.
- Deduplicate enrollment using normalized verified identifier and tenant scope; customer identity across separate businesses should not be shared by default.

## 3. Consent

Separate and record:
- Operational order communications necessary to fulfil an order.
- Loyalty enrollment/points terms.
- Marketing messages (explicit opt-in, withdrawable).
- Optional analytics or personalisation, if added later.

A customer who declines marketing must still be able to order and use essential account functions. Store consent version, purpose, capture method and timestamp; keep withdrawal history.

## 4. Loyalty scheme recommendation

Owner selected points-based loyalty for MVP. Use one outlet-configurable points scheme with a defined earn rule and one basic redemption reward. Do not implement stamps in MVP. Avoid rewarding cancelled/refunded orders. Define whether taxes, discounts, tips or specific categories are excluded from eligible spend with CA/business advice.

## 5. Ledger requirements

Every earn, redeem, expire, adjustment and reversal is an immutable ledger event with:
- customer/loyalty account, outlet/business, event type, points/stamps, related order, actor/system, rule version, expiry if applicable, timestamp and reason.

Balance is computed from ledger or safely cached with reconciliation. The browser cannot set balance. Redemption must be atomic so two concurrent requests cannot spend the same points twice.

## 6. Rewards and dynamic pricing interaction

For MVP, apply loyalty redemption after a valid item price quote under one documented stacking policy. Do not create personalised menu prices based on customer identity or past spending. If dynamic pricing and rewards conflict with minimum margin or tax handling, server rejects the redemption with a clear reason rather than silently producing an invalid total.

## 7. CRM screens and operations

- Search only by fields the role is allowed to view.
- View order/loyalty history needed for support.
- Correct a profile or resolve duplicate enrollment with audit trail.
- Record consent status and withdrawal.
- No bulk marketing export until permissions, consent, rate limits and export audit are in place.

## 8. Out of MVP

Automated email/SMS campaigns, segmentation, churn prediction, third-party CRM sync, social login, customer-specific pricing and cross-brand customer identity graph.


## 9. Owner-confirmed points policy (Q26)

- Points are not cash, cannot be transferred, and are not redeemable for cash.
- Use append-only ledger entries for earn, redeem, expiration, adjustment and reversal. Refund/cancellation creates a reversal event; never edit or delete the original earn record.
- Guest checkout remains available. Loyalty enrollment is optional and uses an appropriate verified identifier; marketing opt-in is separate.
- Before enabling the program, configure eligible spend basis, earn rate, redemption threshold/value, expiry (or explicit no-expiry), reward scope, and interaction with manager discounts. These numeric choices remain open and should be outlet-configurable rather than hardcoded.
