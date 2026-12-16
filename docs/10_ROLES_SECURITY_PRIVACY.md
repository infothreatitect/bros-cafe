# 10 — Roles, Security, Privacy and Audit

## 1. Role/permission baseline

| Capability | Platform operator | Business owner | Outlet manager | Cashier | Kitchen staff | Guest/customer |
|---|---:|---:|---:|---:|---:|---:|
| Manage tenant/outlets | support-only, audited | Yes | Limited | No | No | No |
| Manage users/roles | No routine access | Yes | Limited invitations if enabled | No | No | No |
| Edit menu/base price | No routine access | Yes | Yes, if granted | No | No | No |
| Configure pricing rules | No | Yes | Limited if granted | No | No | No |
| Create manual override | No | Yes | Yes within bounds | No | No | No |
| Pause dynamic engine | Support escalation only | Yes | Yes | No | No | No |
| Create/charge orders | No | Yes | Yes | Yes | No | QR order only |
| View payment/reconciliation | No routine access | Yes | Limited | Tender entries only | No | Own permitted status only |
| Refund/void | No routine access | Yes | Limited by policy | Limited voids if granted | No | Request support only |
| View/change KDS tickets | No | Yes | Yes | Limited view | Own station actions | Own order status only |
| View customer profile | No | Yes | Need-to-know | Minimum necessary | No | Own profile |
| View audit events | Support-only with reason | Yes | Outlet-scoped | Own action history where useful | No | No |

Permission names should be granular, e.g. `menu.write`, `pricing.override`, `pricing.pause`, `orders.void`, `payments.refund`, `customers.read`, `reports.financial.read`.

## 2. Security requirements

- Authentication by a maintained provider or a well-reviewed implementation; secure session cookies (`HttpOnly`, `Secure`, appropriate `SameSite`) when cookie-based.
- MFA strongly recommended for owners and platform operators.
- Server-side authorization on every read/write; UI hiding is not authorization.
- Tenant/outlet access enforced at application and preferably database policy layers.
- Strict input validation and output encoding; protections for injection, XSS, CSRF as applicable, SSRF, IDOR/BOLA, privilege escalation, replay and rate abuse.
- Rate limit QR, quote, login, loyalty enrollment, discount and order endpoints.
- Use TLS; secure CORS allowlist; set security headers; rotate credentials; separate production/staging secrets.
- Do not log passwords, tokens, secrets, full payment details or unnecessary customer PII.
- Dependencies pinned/scanned and updated; review licenses and known vulnerabilities.
- Database backups encrypted and restore-tested.
- Production admin access restricted; all support access time-bound, purpose-coded and audited.

## 3. Secret management

- No private API key, database password, gateway secret, signing key or webhook secret in frontend bundle, source control, public environment variables or logs.
- Client may receive only provider-designated public keys/checkout values.
- Store secrets in server-side environment configuration or a managed secrets vault; use separate secrets per environment.
- Validate webhook signatures using raw request bytes according to the chosen provider's current official documentation.
- Rotate compromised secrets and document incident steps.
- Do not put secrets in screenshots, generated sample configs or checked-in `.env` files; provide `.env.example` with names and blank placeholders only.

## 4. Payment security

- Payment amount must be fetched from the backend's persisted order total.
- Validate provider callback signatures and event identifiers.
- Deduplicate retries and tolerate out-of-order events.
- Do not consider client-side redirect a proof of payment.
- Store provider transaction references and status, not raw card credentials.
- Restrict refunds and manual tender adjustments to authorised roles; audit all financial actions.

## 5. Privacy by design

- Guest checkout must work without collecting phone number, name or email by default.
- Collect phone only for a clearly explained optional purpose such as loyalty/verification; collect marketing consent separately.
- Provide a concise notice stating what is collected, purpose, who processes it, retention and customer contact/rights process, subject to professional review.
- Keep operational messages distinct from marketing messages.
- Use data minimisation and purpose limitation; do not collect precise location for ordinary table ordering unless truly needed.
- Support consent withdrawal/unsubscribe, profile correction and request handling appropriate to applicable law.
- Set documented retention/deletion rules for customer profiles, loyalty history, payment references, receipts and audit records.
- Assess processor/vendor contracts and cross-border data handling where applicable.
- Plan for security incident detection and an appropriate breach-response/notification process.

India's Digital Personal Data Protection Act, 2023 and DPDP Rules, 2025 have phased commencement; confirm which obligations are effective on the actual launch date and obtain privacy advice. Do not assume all provisions commenced at once merely because the Rules were notified.

## 6. Audit events

Audit at minimum:
- Login, repeated failed login, password/auth changes, permission changes.
- Menu/base-price/tax configuration changes.
- Automatic pricing decisions and vetoes.
- Manual override create/cancel/expiry, reason and actor.
- Order discount, void, cancellation, refund and tender correction.
- Payment webhook verification result and reconciliation change.
- Loyalty adjustment/redemption.
- Offline sync conflict resolution.
- Export of financial or customer data; platform support access.

Audit logs should be append-only for normal application users. Avoid recording secrets and full PII in before/after payloads.

## 7. Threat-model checklist

- Guest changes `outletId` or `tableId` to order at another café.
- Cashier submits price `1` or a negative total.
- Customer replays a quote or order request.
- Fake frontend redirect claims payment success.
- Attacker replays a valid webhook.
- Staff member changes own role or refunds without authority.
- Tenant A guesses order IDs belonging to tenant B.
- Offline device replays same order multiple times.
- Ex-employee retains access.
- XSS reads customer session or manipulates checkout.
- QR token is guessed, copied or leaked.
- Real-time stream subscribes to another outlet.

Each scenario needs a mitigation and a regression test.


## 8. Owner-confirmed access and customer-data rules (Q24, Q27–Q28, Q32)

- Staff use named accounts and role-based authorization. A fast PIN may be used for re-authentication, but not as an untraceable shared identity. Overrides/refunds require manager re-authentication. Use a short idle lock and revoke access/session for deactivated staff.
- Registered offline devices require server-enrolled identity and revocation. Protect local queue data using platform-appropriate storage security, collect minimal local customer data, and provide a loss/recovery process. Queue age/capacity remain configuration gates.
- Loyalty enrollment and marketing consent are separate; guest ordering remains available. Record consent purpose/version/time and handle withdrawal.
- Implement customer data access/deletion workflow subject to tax/accounting retention. Do not delete immutable financial records required for audit; de-identify customer profile data when lawfully appropriate.
- Support/operator access must be time-bounded, reason-coded, scoped and audited. Before pilot assign a daily reconciliation owner, incident escalation contact and backup/restore drill owner.

## 9. Current local-demo authorization boundary

The emulator-only API currently enforces these minimum role gates on the server:

- Business owners and Outlet managers can update the menu and issue/revoke table QR links.
- Business owners, Outlet managers and Cashiers can quote and create counter orders, list outlet orders, and record cash tenders. Card, UPI and external tender methods are disabled until provider/terminal verification exists.
- Cashiers receive order lists without payment status or total fields.
- Business owners and Outlet managers can view reports; only Business owners can view the audit list.
- Business owners, Outlet managers, Cashiers and Kitchen staff can view KDS tickets. Only Business owners, Outlet managers and Kitchen staff can transition them; transitions must follow the configured state sequence.
- Guest QR menu, quote and order requests require an active, unguessable table token. The API stores only the token hash and binds quotes/orders to the token's table and outlet.

These are a local-demo baseline, not a complete permissions engine. Platform-operator support access, granular permission grants, staff invitation, refund/void policy, production rate limiting, and comprehensive role/tenant integration tests are still pending. Do not treat the demo tender endpoint as a gateway or production payment flow.
