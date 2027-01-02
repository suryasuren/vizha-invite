# Prepared delivery recovery contract

The PostgreSQL job remains the send authority. The encrypted payload store is a worker-only record of the exact prepared email. Neither a browser request nor the existence of a stored payload authorizes sending.

## Order of operations

1. Claim an eligible paid job using a fenced lease. Staging only claims test cards and videos for the configured account. Production only claims live jobs.
2. Read the immutable purchased invitation and billing recipient from PostgreSQL.
3. Read the job's existing prepared payload. If absent, render and validate it, insert once, then read it back.
4. Revalidate recipient/item identity and the bounded message contract.
5. Commit the message digest and `sending` state under the lease/order checks.
6. Send with the stable job key and record provider acceptance.

Preparation/storage failures may retry within the existing five-attempt backoff. A crash after provider contact, an expired sending lease, or an unverifiable acknowledgement remains uncertain. No automatic resend is allowed. Provider acceptance is not delivery confirmation.

## Staging invitation tests

A verified Razorpay test capture can send a **real email** to one test account. No real money moves. This uses the existing delivery queue and encrypted object store with no migration or backfill. The first transition to paid creates one job per eligible card or video in the payment transaction. Pending, failed, fully refunded, unrelated and already paid test orders do not create new work. The worker checks the verified account, billing email, captured amount, currency and refund status before rendering and again before sending.

1. Release the same revision to the staging web app, webhook/recovery processes and a separate supervised worker. Check the database identity and schema before enabling delivery. The Render Blueprint configures the web service only.
2. Set `APP_ENV=staging`, `RAZORPAY_MODE=test`, `EMAIL_DELIVERY_MODE=test`, `STAGING_INVITATION_TEST_DELIVERY=true` and `STAGING_DELIVERY_TEST_EMAIL=vizhainvites2026@gmail.com` in all three environments. The existing Blueprint uses the legacy switch `STAGING_VIDEO_TEST_DELIVERY` for both formats when the new switch is absent. Include that exact address in `STAGING_EMAIL_ALLOWLIST`. Other accounts never have their orders redirected to the test address.
3. On the worker, install Node dependencies with `npm ci --include=dev` and follow the [video runtime setup](../standards/video-template-v1/OPERATIONS.md#run-the-worker) for Python, FFmpeg, ClamAV, private source storage and temporary disk. Install the worker credentials below. Set `STAGING_DELIVERY_ENABLED=true`, a verified staging sender in `STAGING_DELIVERY_EMAIL_FROM`, a dedicated Resend API key, a separate random payload key and a stable key ID. Keep the keys out of the web service. For cards, install Google Chrome on macOS or run `npx playwright install chromium` on Linux.
4. Run `npm run backend:delivery:worker -- --check` on that host. It verifies the card browser, scanner and encoder runtime as well as database configuration. Then supervise `npm run backend:delivery:worker -- --watch` with restart on failure. It claims one job at a time, polls every ten seconds when idle and recovers expired test leases. The admin preview worker has a different command and workload.
5. Sign in with the verified test mailbox. Personalize a card and an English video and complete a new test payment. Check **Account → Orders → View details** and **Admin → Orders**. Expect separate emails for each invitation. Verify one JPEG per card page and one combined PDF in the card email, and one playable, unwatermarked 1080 × 1920 MP4 in the video email. Compare the wording with the purchased edits. A signed Resend delivery event confirms acceptance by the receiving mail server. It does not confirm that the customer opened the email.

### Failure and rollback

- Run `npm run backend:delivery:status` on the same environment. Check the worker logs by job ID. Queued work persists across worker outages. Resolve missing storage access, stale scanner signatures or invalid credentials before restarting.
- Preparation failures and explicit HTTP 429 rejections retry at 30, 60, 120 and 240 seconds with a maximum of five total attempts. A stored payload and its idempotency key are reused. Permanent provider rejection or exhausted retries stop the job. Check the sender, source, key versions and provider record before operator recovery.
- A timeout, unknown acknowledgement, conflicting response or server failure after submission leaves the outcome uncertain. Check Resend before any operator action. Never replay uncertain sends, delete jobs or pay again to recover an email. A refund cannot recall an already submitted message.
- To pause, stop the worker and set `STAGING_INVITATION_TEST_DELIVERY=false` on the web and recovery services. Preserve jobs, encrypted payloads and keys. Inspect queued and uncertain work before re-enabling the worker. Rechecking a previously paid test order does not start a new delivery.

## Storage and keys

`deliveryPayloadStore` requires an explicit `environment` and a 32-byte hexadecimal `dataKey`. Hosted storage uses the environment's PostgreSQL `object_store` table with conditional `onlyIfNew` writes in `invitation-payloads-{environment}-v1`, through the worker's existing database configuration. There is no public object URL or browser download endpoint.

Each encrypted record is `v1.{keyId}.{base64}`. AES-GCM authenticates its environment namespace, job ID and key ID. `keyId` defaults to `initial`; configure a deliberate ID for a release. To switch keys, pass the new `keyId`/`dataKey` and retain old secrets in `previousKeys` keyed by their original IDs (maximum three). New objects use the new key; existing objects remain immutable and require their retained key. This is read compatibility during rotation, not an automatic re-encryption or key-retirement procedure.

Use separately generated secrets for each purpose and environment. Do not reuse the payment encryption key or print keys in logs. Do not remove an old key while retained objects/backups still need it. Secret-manager custody, re-encryption/retirement, backup retention and deletion reconciliation require operational implementation and a recovery drill.

The explicit `local` adapter is for isolated tests with a private temporary directory; it is rejected for production. It is not a hosted fallback. Files are created with mode 0600 and directories with 0700.

## Trusted worker command

`npm run backend:delivery:worker` performs no work by default. `--check` validates configuration plus database identity/schema and reports only non-sensitive readiness fields. It does not contact the email API or prove object-store access. `--process` claims at most one eligible job, prepares/sends it through the durable protocol, and releases Chromium/database resources. Only a controlled trusted worker host should invoke it. This is not a browser/API endpoint or a deployed scheduler.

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

The app origin must be HTTPS for email links. Production retains `NODE_ENV=production`, `PRODUCTION_RELEASE=true` and the existing backend environment guards. Staging video processing requires explicit test payment and email modes. Configuration rejects shared current credentials and reused authentication/payment encryption secrets. Tokens and keys must come from the host's secret manager; never put them in browser-prefixed variables or command-line arguments.

For live document delivery, run the checked-out artifact with installed Chromium (`npx playwright install --with-deps chromium`) and its packaged public fonts/shared assets. Database artwork is restricted to recorded, checksum-verified product assets. The worker requires a host that supports Chromium and the full preparation deadline; it is not bundled into the short-lived Next server function. Host provisioning, scheduling, capacity limits, health/alerting and process-manager termination grace are still release work.

SIGTERM/SIGINT stop work through an abort signal. A stop before claim leaves the attempt untouched; interrupted preparation returns to bounded retry; interruption after the sending boundary holds the job as uncertain. A forced kill is recovered using the existing lease-expiry rules. Never automatically resend uncertain jobs. The job-status command remains the read-only queue inspection tool; `--recover-expired` is an explicit bounded mutation.

## Limits and release gaps

Prepared messages are limited to the 18 MiB encoded attachment budget plus 2 MiB for message metadata/body. Attachments use unique safe filenames and base64 content. Each video email carries one MP4 capped at 13 MiB before encoding. The encoder adjusts its bitrate to the duration and reserves space for audio and container overhead. Each e-invitation email contains one full-resolution JPEG per page and a single PDF with those pages in order. The renderer checks QR codes on the final JPEGs. Oversized packages use the same JPEGs and PDF in an authenticated, expiring ZIP download. The worker verifies the catalogue type against the purchased design and video publication before rendering and again before sending. It blocks incompatible cached attachments, including old PNG-only messages. Existing private archives remain readable until expiry.

The worker must receive `payloads`, `prepare` and `send` dependencies. No scheduler or hosted live worker is configured by this change. Hosted conditional-write/readback behavior, bucket access denial, credential isolation, lifecycle cleanup and object restore have not been certified. Local verification covers encrypted temporary files, encrypted PostgreSQL payloads, simulated provider responses and a synthetic video export with the real scanner and encoder. Live payments remain disabled by the existing payment configuration gate.
