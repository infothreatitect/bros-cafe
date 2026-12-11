# 14 — Deployment, Configuration and Operations Runbook

## 1. Environments

Maintain at least:
- Local development with synthetic/test data.
- Staging with isolated database and payment-provider sandbox credentials.
- Production with separate database, keys, domains and restricted access.

Never copy production secrets or raw customer data into local/staging by default.

## 2. Configuration categories

Provide an `.env.example` or equivalent with blank placeholders only. Names are illustrative and must be adapted to chosen stack:

- `APP_ENV`, `APP_BASE_URL`, `API_BASE_URL`.
- `DATABASE_URL` (server only).
- `SESSION_SECRET` / auth-provider server secret.
- `PAYMENT_PROVIDER`, provider public key/identifier (public only where provider designates it), `PAYMENT_PROVIDER_SECRET`, `PAYMENT_WEBHOOK_SECRET` (server only).
- `OBJECT_STORAGE_BUCKET`, access keys or workload identity (server only).
- `REALTIME_ENDPOINT` / message-broker config (server only where applicable).
- `LOG_LEVEL`, error monitoring DSN (ensure DSN sensitivity is understood), tracing configuration.
- `SMS_OTP_PROVIDER` and server-side credentials if phone verification is enabled.

No actual values should be included in documentation or source control. Use managed secret storage for production.

## 3. Database migrations

- Version every schema migration.
- Review migrations before production; back up before destructive changes.
- Use transactions where supported and design rollout for tables/columns needed by old and new app versions.
- Never rewrite historic order snapshots in a menu migration.
- Add unique constraints for payment webhook event IDs, idempotency keys, pricing evaluation keys and sync operation IDs.

## 4. Observability

Track at minimum:
- API latency/errors by route (without sensitive payloads).
- Pricing job success/failure/lag, number of decisions and veto reasons.
- Price quote expiry/refresh rate and checkout abandonment.
- Payment initiation/capture/failure/unknown states, webhook delay/duplicates and reconciliation mismatch count.
- Order-to-KDS routing latency and stuck tickets.
- Offline sync queue depth and conflict count.
- Database connections/latency, storage use, backup success.
- Authentication failures and permission-denied spikes.

Alert on failed pricing jobs, unknown or mismatched payments, stuck KDS routing, backup failure, elevated server errors, unexpected tenant access failures and backlog growth.

## 5. Backup and recovery

- Automated encrypted database backups and point-in-time recovery where available.
- Define recovery point objective (RPO) and recovery time objective (RTO) with owner before production.
- Test restores periodically; successful backup job status alone is not evidence of recoverability.
- Define what happens if the payment provider is unavailable, the app host is unavailable, a device is lost or the database must be restored.
- Keep logs and audit data protected from the same compromise as the primary app account where feasible.

## 6. Pricing worker operations

- Persistent scheduled job every 15 minutes using outlet-local time windows converted consistently to UTC.
- Store job/evaluation IDs and idempotency keys.
- Monitor missed windows and run lag.
- Skip stale windows by default rather than applying multiple delayed price movements at once.
- Pause pricing automatically if input telemetry is inconsistent or the worker cannot persist price state.
- Provide operator action to pause globally/per outlet/per item and record reason.

## 7. Payment operations

- Document merchant dashboard access, provider settlement timing, webhook troubleshooting and refund policy.
- Use a reconciliation queue for unknown statuses; never guess success.
- Do not store secrets in logs.
- Rotate keys according to provider recommendations and immediately on suspected disclosure.

## 8. Incident runbooks to prepare

1. Price changed incorrectly.
2. Orders show paid but gateway says otherwise.
3. Duplicate payment or duplicate order.
4. KDS not receiving tickets.
5. Internet outage/offline POS queue.
6. Database unavailable or restore required.
7. Suspected tenant data exposure or personal-data breach.
8. Lost/stolen POS device or staff account compromise.

Each runbook should contain owner, triage queries, pause switches, customer communication, remediation, rollback and post-incident audit.


## 7. Owner-confirmed operational requirements

- Offline mode is limited to one registered POS device queuing POS/takeaway sales at fixed/base prices from the last synced menu and tax snapshot. Gateway initiation, QR checkout and server dynamic repricing are unavailable offline.
- Do not enable offline final tax invoices until the CA-approved invoice numbering/tax policy is configured. Queue age/capacity must be set and monitored before pilot.
- Register/revoke offline devices, monitor queue length/age, retain operation IDs and provide a recovery/export procedure after device loss.
- Before pilot, name the daily reconciliation owner and incident escalation contact; practice duplicate/unknown payments, offline sync conflicts, backup restore and support-access audit.
- Owner prefers broad modern browser/printer compatibility without initial certification. Document this as best-effort until the target POS/browser/printer is physically tested; do not promise generic printer/cash-drawer control that the browser/OS may not expose.
