# Prepared delivery recovery contract

The PostgreSQL job remains the send authority. The encrypted payload store is a worker-only record of the exact prepared email. Neither a browser request nor the existence of a stored payload authorizes sending.

## Order of operations

1. Claim a paid/live job using a fenced lease.
2. Read the immutable purchased invitation and billing recipient from PostgreSQL.
3. Read the job's existing prepared payload. If absent, render and validate it, insert once, then read it back.
4. Revalidate recipient/item identity and the bounded message contract.
5. Commit the message digest and `sending` state under the lease/order checks.
6. Send with the stable job key and record provider acceptance.

Preparation/storage failures may retry within the existing five-attempt backoff. A crash after provider contact, an expired sending lease, or an unverifiable acknowledgement remains uncertain. No automatic resend is allowed. Provider acceptance is not delivery confirmation.

## Storage and keys

`deliveryPayloadStore` requires an explicit `environment` and a 32-byte hexadecimal `dataKey`. Hosted storage uses the environment's PostgreSQL `object_store` table with conditional `onlyIfNew` writes in `invitation-payloads-{environment}-v1`, through the worker's existing database configuration. There is no public object URL or browser download endpoint.

Each encrypted record is `v1.{keyId}.{base64}`. AES-GCM authenticates its environment namespace, job ID and key ID. `keyId` defaults to `initial`; configure a deliberate ID for a release. To switch keys, pass the new `keyId`/`dataKey` and retain old secrets in `previousKeys` keyed by their original IDs (maximum three). New objects use the new key; existing objects remain immutable and require their retained key. This is read compatibility during rotation, not an automatic re-encryption or key-retirement procedure.

Use separately generated secrets for each purpose and environment. Do not reuse the payment encryption key or print keys in logs. Do not remove an old key while retained objects/backups still need it. Secret-manager custody, re-encryption/retirement, backup retention and deletion reconciliation require operational implementation and a recovery drill.

The explicit `local` adapter is for isolated tests with a private temporary directory; it is rejected for production. It is not a hosted fallback. Files are created with mode 0600 and directories with 0700.

## Trusted worker command

`npm run backend:delivery:worker` performs no work by default. `--check` validates configuration plus database identity/schema and reports only non-sensitive readiness fields. It does not contact the email API or prove object-store access. `--process` claims at most one paid/live job, prepares/sends it through the durable protocol, and releases Chromium/database resources. Only a controlled trusted worker host should invoke it. This is not a browser/API endpoint or a deployed scheduler.

Set the following variables with the active `STAGING_` or `PRODUCTION_` prefix, in addition to the existing backend/database configuration:

| Suffix after environment prefix  | Purpose                                                               |
| -------------------------------- | --------------------------------------------------------------------- |
| `DELIVERY_ENABLED`               | Explicit `true` opt-in before either check/process mode               |
| `DELIVERY_RESEND_API_KEY`        | Separate environment-specific server-only sender credential           |
| `DELIVERY_EMAIL_FROM`            | Verified domain sender required in Production                         |
| `DELIVERY_TEST_EMAIL`            | Staging-only recipient; must also appear in `STAGING_EMAIL_ALLOWLIST` |
| `DELIVERY_REPLY_TO`              | Optional validated reply address                                      |
| `DELIVERY_PAYLOAD_KEY`           | Separately generated 32-byte hexadecimal encryption key               |
| `DELIVERY_PAYLOAD_KEY_ID`        | Explicit version identifier for new payloads                          |
| `DELIVERY_PREVIOUS_PAYLOAD_KEYS` | Optional JSON object of up to three retained key IDs/secrets          |

The app origin must be HTTPS for email links. Production retains `NODE_ENV=production`, `PRODUCTION_RELEASE=true` and the existing backend environment guards. Staging forces sender test mode regardless of a global `EMAIL_DELIVERY_MODE` value. Configuration rejects shared current credentials and reused authentication/payment encryption secrets. Tokens and keys must come from the host's secret manager; never put them in browser-prefixed variables or command-line arguments.

Run the checked-out artifact with installed Chromium (`npx playwright install --with-deps chromium`) and its packaged public fonts/shared assets. Database artwork is restricted to recorded, checksum-verified product assets. The worker requires a host that supports Chromium and the full preparation deadline; it is not bundled into the short-lived Next server function. Host provisioning, scheduling, capacity limits, health/alerting and process-manager termination grace are still release work.

SIGTERM/SIGINT stop work through an abort signal. A stop before claim leaves the attempt untouched; interrupted preparation returns to bounded retry; interruption after the sending boundary holds the job as uncertain. A forced kill is recovered using the existing lease-expiry rules. Never automatically resend uncertain jobs. The job-status command remains the read-only queue inspection tool; `--recover-expired` is an explicit bounded mutation.

## Limits and release gaps

Prepared messages are limited to the 18 MiB encoded attachment budget plus 2 MiB for message metadata/body. Attachments must have unique safe PNG filenames and base64 content. The renderer separately verifies original-resolution PNG pages and QR codes. Larger invitation packages still require private export storage and authorized expiring downloads; this payload store does not implement that workflow.

The worker must receive `payloads`, `prepare` and `send` dependencies. No scheduler or hosted live worker is configured by this change. Hosted conditional-write/readback behavior, bucket access denial, credential isolation, lifecycle cleanup and object restore have not been certified. Current verification uses encrypted temporary files, captured provider responses and an isolated PostgreSQL database. Live payments remain disabled by the existing payment configuration gate.
