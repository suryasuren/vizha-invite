# Isolated staging operations activation

Status: implementation and captured-delivery tests pass. The owner approved staging activation and selected `vizhainvites2026@gmail.com` as the project address on 2026-11-19. No new alert email has been sent yet.

## Prepared configuration

- Use the existing isolated Netlify site and restricted staging database. No new monitoring subscription or plan upgrade. Existing hosting/storage/email usage limits still apply.
- `VIZHA_OPERATIONS_ENABLED=true` enables private structured request logs and a native scheduled inspection every five minutes. Next.js `after` and Netlify `waitUntil` keep log delivery after the HTTP response; logging errors cannot change completed commerce results.
- Store only server-generated request UUID, timestamp, finite operation/failure names, HTTP status, duration and outcome in a separate private `operations-staging-v1` blob namespace. Strict validation rejects bodies, URLs, cookies, tokens, addresses and arbitrary extra fields. Do not expose this store through an application endpoint.
- Retain seven completed UTC days plus the current day. Bounded cleanup reports an incomplete backlog rather than silently claiming retention passed. This policy covers operational metadata; financial and immutable webhook receipts are retained separately.
- Inspect credential lifetimes against the database clock and issuance/renewal timestamps, overdue/dead webhook work, recent API failures and log cleanup. Unavailable inspection is a failure. The latest aggregate observation is retained privately; no account identifiers are included.
- Alerts use a durable pending notification ID and conditional lease before delivery. Concurrent monitors cannot both acquire that lease; an uncertain provider acknowledgement retries the same idempotency key. Recovery gets a separate notification. Unresolved pending delivery older than 23 hours requires operator review instead of unsafe replay beyond the provider idempotency window.
- Alert ownership: the repository/site owner, Surya. Approved recipient: `vizhainvites2026@gmail.com`, selected by the owner for this project. Delivery to this address still requires verification. Use the existing sending-only key restricted to `staging-mail.vizhainvites.com`. No broader email credential or new recipient is required.
- `VIZHA_OPERATIONS_ALERTS_ENABLED` stays false until the deployed logging/inspection baseline passes. `VIZHA_OPERATIONS_ALERT_EMAIL` must match the existing staging allowlist.

## Approved activation

Enable ongoing staging incident/recovery alerts to the proposed recipient and send at most four deliberate acceptance emails: expiry failure/recovery and API-contract failure/recovery. Generated fixtures are restored/removed after each rehearsal. Provider acceptance alone is not inbox-delivery proof. Previous sign-in-email allowances are exhausted; this is a separate purpose and ongoing setting.

No product-site change, live payment, refund or paid-plan purchase is part of activation. The operator should review the private latest snapshot and scheduled function logs; independent external detection of a complete hosting outage remains a separate availability requirement.

## Operator procedure

On an alert, inspect finite failed checks and timestamps in `monitor/latest`; inspect request references in private retained logs if relevant. Never copy raw credentials or customer records into a ticket. Restore the cause, wait for the next observed healthy inspection, and verify the recovery message. A missing heartbeat for more than ten minutes requires inspection of the schedule/function/provider, even when no alert arrived. Sender failures remain pending; do not generate a new notification ID to retry them.

The account owner controls Netlify team access, MFA and credential rotation. Grant infrastructure access only to authorized maintainers; application users have no log-store access. Do not grant an external monitoring service account-wide credentials to work around a plan restriction.

The provider retains idempotency keys for 24 hours; the 23-hour operational cutoff leaves a margin for transport uncertainty. See [Resend idempotency keys](https://resend.com/docs/dashboard/emails/idempotency-keys).
