# Phase 8: Opening-day walkthrough - Context

**Gathered:** 2026-12-23
**Status:** Waiting for the owner's approval

<domain>
## Phase Boundary

The staff run a practice shift on the café's own tablet, phones and printer, and the money is right at the end. Today the app runs only on the owner's laptop, so it has to go online first.

</domain>

<decisions>
## Implementation Decisions

### Already agreed by the owner
- **D-01:** Firebase on the Blaze plan, with Neon as the database.
- **D-02:** Customers pay at the counter. UPI is checked on the café's phone. No Razorpay and no GST for now.
- **D-03:** `main` and anything online change only when the owner agrees.

### Part 1: going online (plan 08-01)
- **D-04:** The live app gets its own Firebase project and its own Neon project. The laptop copy keeps working as it does now, with test data.
- **D-05:** The server starts in two cases only: the laptop's test setup, or the one live project named in the code. The test commands keep refusing the live project.
- **D-06:** The live database address is stored in Google's secret store. The owner types it there. It is never in the code, the chat or GitHub.
- **D-07:** Four staff logins, one per person, each with that person's own email. Nobody can sign up by themselves. The sign-in page gets a "Forgot password?" link. It is used for the first password too, so no one else ever sees it.
- **D-08:** The server and the database are in the same region, as near to Mumbai as both offer.
- **D-09:** The number of servers is limited, and the owner sets a spending alert. An alert sends an email; it does not stop spending.
- **D-10:** The live app hides pages that do nothing yet (Pricing, Staff access, settings and similar). The customer QR demo stays switched off. The sign-in page and the side menu stop saying "demo" and "emulator".
- **D-11:** Before staff use it: each role is tried against the live server, a stranger's account is refused, and going back to the previous version is tried once.

### Part 2: the practice day (plan 08-02)
- **D-12:** Practice uses a copy of the live database (a Neon branch). For opening day the app is switched back to the clean one, so practice orders never reach the real reports.
- **D-13:** First a short try at home with one phone. Then one practice shift of about two hours at the café: 25 orders, 10 of them within 15 minutes.
- **D-14:** Every order is also written on paper. The paper is compared with the app at the end.
- **D-15:** It is passed only if all the rules in `docs/PRACTICE_DAY.md` are met. If a money rule fails, it is fixed and the practice is repeated.
- **D-16:** The app cannot take orders without internet. The practice includes switching to a phone hotspot, and then to paper.
- **D-17:** The printer is tried early, during the short try. If the café has none, the shift runs without printed bills, and this is written down as not checked.

### Claude's Discretion
- How the live settings are built in, the cloud Node version, and the size of the server.

</decisions>

<approaches>
## Approaches

1. **Go online, then practise (chosen).** The practice tests exactly what will be used on opening day. The work is needed anyway.
2. Practise over the café's Wi-Fi with the laptop as the server. Sooner, but the laptop's sign-in is a test tool without real security, and the online version would still be untested.
3. Practise on the laptop only. No setup, but it says nothing about the tablet, the sound, the printer or the internet.

</approaches>

<costs>
## Running Costs (prices read on 2026-12-23)

- **Neon Free** includes 100 compute hours a month for each project. The kitchen screen keeps the database awake: 0.25 units x 14 hours x 30 days = 105. Enough for practice, too little for a full month.
- **Neon Launch** is $0.106 per compute hour, so about $11 a month at the smallest size, plus a little storage. It can restore the last 7 days; Free only the last 6 hours. Move to it before opening day.
- **Firebase Blaze** has 2 million free server calls a month. Two screens that refresh every 5 seconds for 12 hours a day make about 520,000. It needs a payment card and may still charge small amounts.

</costs>

<needed_from_owner>
## Needed From The Owner

- A Firebase project on Blaze and a new Neon project (step-by-step guide comes with 08-01).
- The name, email and role of each staff member.
- Which tablet, phones and printer the café has, and whether its internet works yet.
- Final menu, address, phone and FSSAI number. The practice can run with the sample menu; opening day cannot.

</needed_from_owner>

<timeline>
## Dates

| When | What |
|---|---|
| 24 to 26 December | App made ready to go online. Owner opens the two accounts. |
| 27 December | Online. Short try at home. |
| 28 or 29 December | Practice shift at the café |
| 30 December | Fixes, and the money part again if needed |
| First days of January | Final menu and bill details, clean database, second short practice |

</timeline>

<canonical_refs>
## Canonical References

- `docs/PRACTICE_DAY.md`: the checklist for the owner and staff
- `docs/14_DEPLOYMENT_OPERATIONS.md`: separate live setup, backups, lost device
- `docs/DECISIONS_LOG.md`: payments, cancelling, kitchen steps, café day

</canonical_refs>

<code_context>
## Existing Code Insights

- `functions/src/index.ts`: refuses to start without the test sign-in and a `demo-` project
- `functions/src/database.ts`: reads the address from the root `.env`, which does not go online
- `frontend/src/lib/firebase.ts`: always uses sign-in at `127.0.0.1:9099`
- `firebase.json`: the server region is `us-central1`, far from Mumbai
- `scripts/seed-dev-accounts.mjs`: makes test accounts only; its database part can be reused for real staff
- `scripts/setup-outlet.mjs`, `scripts/import-menu.mjs`: café name, tables, bill details and menu

</code_context>

<deferred>
## Deferred Ideas

- Taking orders without internet, automatic UPI checking, a typed-in cash count, and staff management inside the app.

</deferred>

---

*Phase: 08-opening-day-walkthrough*
