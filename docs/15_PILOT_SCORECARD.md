# 15 — Pilot Measurement and Analytics Plan

## 1. Experiment question

Does bounded, transparent demand pricing improve the pilot café's commercial outcomes or operations without causing unacceptable customer confusion, lower conversion, reduced contribution, or staff burden?

## 2. Baseline period

Before enabling customer-facing automatic price changes:
- Run stable base prices and collect orders for enough comparable windows to form a baseline.
- Confirm order data completeness and item cost/floor data for test items.
- Record opening hours, holidays, one-off events, promotions, weather only if the café already records it and it can be collected lawfully; do not overcomplicate initial data collection.
- Exclude closed periods, data outages and special events from normal baseline unless modelled separately.

## 3. Experiment design

- Select a small group of items with adequate volume and clear cost/floor data.
- Prefer a control group of similar items or matched time windows that remain at stable prices.
- Separate price-down and price-up experiments so the effect of each is observable.
- Avoid changing other promotions for test and control items simultaneously where practical.
- Define sample size and evaluation duration before reading results; a low-volume café may require more weeks.
- Do not use the same time windows to build the baseline and evaluate outcomes without documenting that leakage.
- Pause if complaints, pricing errors or margins cross agreed guardrails.

## 4. Required metrics

### Commercial
- Net sales excluding taxes/refunds according to accounting definition.
- Contribution estimate = net item revenue less recorded item cost; report data coverage and uncertainty when costs are estimated.
- Contribution per available item-hour.
- Units sold and average realised unit price.
- Off-peak orders/revenue by comparable period.
- Order size and mix.

### Customer
- QR menu visit → quote → checkout → confirmed order funnel.
- Quote expiry/price-change reconfirmation rate.
- Cart abandonment after price refresh.
- Refund/cancellation/complaint counts attributable to price changes.
- Loyalty sign-up and repeat visit rates only where customer identity is voluntarily and lawfully available.

### Operations
- Order entry and correction time if measurable.
- Order-to-KDS latency, kitchen prep time and wrong/missed ticket count.
- Payment mismatch/reconciliation rate.
- Manager override frequency, reasons and duration.
- Offline queue conflicts and staff time spent resolving them.

### Pricing integrity
- Number of automatic evaluations by classification.
- Movement count by item and direction.
- Percentage of decisions vetoed and reason.
- Percentage of time at base, lower tiers and upper tiers.
- Price floor blocks and max-limit hits.
- Mean/median time between customer-visible price changes.

## 5. Proposed guardrails

Set explicit owner-approved tripwires before test start. Suggested categories:
- Any confirmed-order repricing or unapproved price movement → immediate stop and incident review.
- Any price below configured floor or above cap → immediate stop.
- Any unexplained payment mismatch or duplicate capture → pause affected online checkout until resolved.
- A meaningful increase in price-related complaints or checkout abandonment vs. control → review and likely pause price-up experiment.
- Negative contribution or unsafe stock/capacity situation → disable automatic discounting for the affected item.

Numerical customer/business guardrails should be set with the pilot owner after baseline; there is no universal target that is valid for every café.

## 6. Reporting cadence

- Daily operational report: sales, order exceptions, payment reconciliation, KDS issues, price-change log.
- Weekly experiment review: test vs control, contribution, conversion, complaints, overrides and data quality.
- End-of-pilot decision: stop, adjust, extend or prepare SaaS packaging. Summarise confounders and confidence; do not claim causal effect if the design does not support it.

## 7. Decision criteria after pilot

Continue only if:
- Reliability/security gates pass.
- Owners and staff can explain and operate the pricing controls.
- Customer response is acceptable.
- Contribution or another pre-declared outcome improves enough to justify complexity.
- The result is repeatable across multiple comparable windows, not just one busy weekend.

If not, consider pivoting the core pricing feature toward off-peak promotions and manager-scheduled price windows while retaining the wider café suite.


## 6. Owner-confirmed pilot gate (Q31)

Do not pick numeric success thresholds until stable-price baseline data exists. Collect baseline data, then pre-register targets for contribution margin, QR checkout completion, order accuracy, payment reconciliation, complaints/refunds and price-change frequency before enabling the live experiment. Stop immediately for billing mismatch, duplicate charges/orders, customer harm, or a price-rule violation. Keep dynamic increases disabled until pricing disclosures and customer-facing price movement receive the required owner/legal review.
