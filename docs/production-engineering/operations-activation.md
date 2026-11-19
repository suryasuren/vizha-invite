# Isolated staging operations activation

Status: active and verified on isolated staging. The owner selected `vizhainvites2026@gmail.com` for project emails and confirmed all four operational test messages arrived in Inbox. Both expiry and actual API-response faults produced one incident and one recovery notification; generated fixtures were removed. The separately approved single sign-in test was also delivered and confirmed in Inbox. See `evidence/b33.json`.

## Active configuration

- Use the existing isolated Netlify site and restricted staging database. No new monitoring subscription or plan upgrade. Existing hosting/storage/email usage limits still apply.
- `VIZHA_OPERATIONS_ENABLED=true` enables private structured request logs and a native scheduled inspection every five minutes. Next.js `after` and Netlify `waitUntil` keep log delivery after the HTTP response; logging errors cannot change completed commerce results.
- Store only server-generated request UUID, timestamp, finite operation/failure names, HTTP status, duration and outcome in a separate private `operations-staging-v1` blob namespace. Strict validation rejects bodies, URLs, cookies, tokens, addresses and arbitrary extra fields. Do not expose this store through an application endpoint.
- Retain seven completed UTC days plus the current day. Bounded cleanup reports an incomplete backlog rather than silently claiming retention passed. This policy covers operational metadata; financial and immutable webhook receipts are retained separately.
- Inspect credential lifetimes against the database clock and issuance/renewal timestamps, overdue/dead webhook work, recent API failures and log cleanup. Unavailable inspection is a failure. The latest aggregate observation is retained privately; no account identifiers are included.
- Alerts use a durable pending notification ID and conditional lease before delivery. Concurrent monitors cannot both acquire that lease; an uncertain provider acknowledgement retries the same idempotency key. Recovery gets a separate notification. Unresolved pending delivery older than 23 hours requires operator review instead of unsafe replay beyond the provider idempotency window.
- Alert ownership: the repository/site owner, Surya. Approved recipient: `vizhainvites2026@gmail.com`, selected by the owner for this project. Delivery to this address is verified by provider delivery records and the owner’s Inbox confirmation. Use the existing sending-only key restricted to `staging-mail.vizhainvites.com`. No broader email credential or new recipient is required.
- `VIZHA_OPERATIONS_ALERTS_ENABLED=true` was activated after the deployed logging/inspection baseline passed. `VIZHA_OPERATIONS_ALERT_EMAIL` must match the existing staging allowlist.

## Approved activation

The owner approved ongoing staging incident/recovery alerts to the project recipient and at most four deliberate acceptance emails: expiry failure/recovery and API-contract failure/recovery. Generated fixtures are restored/removed after each rehearsal. Provider acceptance alone is not inbox-delivery proof. Previous sign-in-email allowances are exhausted; this is a separate purpose and ongoing setting.

No product-site change, live payment, refund or paid-plan purchase is part of activation. The operator should review the private latest snapshot and scheduled function logs; independent external detection of a complete hosting outage remains a separate availability requirement.

## Operator procedure

On an alert, inspect finite failed checks and timestamps in `monitor/latest`; inspect request references in private retained logs if relevant. Never copy raw credentials or customer records into a ticket. Restore the cause, wait for the next observed healthy inspection, and verify the recovery message. A missing heartbeat for more than ten minutes requires inspection of the schedule/function/provider, even when no alert arrived. Sender failures remain pending; do not generate a new notification ID to retry them.

The account owner controls Netlify team access, MFA and credential rotation. Grant infrastructure access only to authorized maintainers; application users have no log-store access. Do not grant an external monitoring service account-wide credentials to work around a plan restriction.

The provider retains idempotency keys for 24 hours; the 23-hour operational cutoff leaves a margin for transport uncertainty. See [Resend idempotency keys](https://resend.com/docs/dashboard/emails/idempotency-keys).

All four deliberate operational messages and the separately approved sign-in message have been sent. Ongoing incident/recovery notifications remain enabled. Do not silently extend the deliberate test-email allowance in a future rehearsal.
