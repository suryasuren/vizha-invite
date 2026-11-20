# Durable payment webhook processing

On Netlify, `payment-webhook-ingress.mts` serves the same `/api/payments/webhook/` URL through a small dedicated function. The Next.js route and native function share `handlePaymentWebhook`; the native path avoids starting authentication and page-rendering modules. Its pool is bounded to one connection per process. The configured application role and deployment identity are checked in the same SQL statement that inserts the event.

The webhook verifies the HMAC over the exact raw bytes using the current or
retained previous secret, then validates the event schema. Supported events are
committed to `payment_webhook_inbox` before the existing `{received:true}` response.
The inbox stores an event ID, raw-byte digest, event type, order ID and integration
flag. It contains no raw customer payload, signature or webhook secret. A duplicate
ID with different bytes fails with 409; an identical retry preserves the job state.
Unsupported events are acknowledged without work.

`netlify/functions/payment-webhooks.mts` runs every minute on a published staging
deployment in test-payment mode. Netlify does not expose scheduled functions as
public URL invocations. Each run claims at most four independent jobs, with
`SKIP LOCKED`, two-minute leases and a 24-second provider/storage cancellation
signal. The platform has a 30-second execution limit. A hard interruption can
leave a lease; a subsequent run recovers it. Database work is transactional, and
late workers cannot acknowledge a replacement lease. Provider reconciliation and
immutable business effects finish before the inbox becomes processed.

Failures retry with exponential delays from 30 seconds up to one hour. After 12
attempts the event is retained as dead for operator investigation. A duplicate
callback never resets attempts or revives dead work. No unprocessed or dead
records are automatically deleted. Existing immutable payment/event receipts
remain retained. Production retention policy, capacity and operator alert delivery
must be accepted separately before launch.

The worker logs aggregate processed/retried/expired counts and queue state/age,
without event IDs, customer data or credentials. A worker exception reports only
`UNAVAILABLE`. Investigate any dead events, expired leases that do not recover,
or a growing queue older than two schedule intervals. Verify the provider and
storage first; do not create a replacement payment or reset attempts blindly.
After resolving a cause, replay only the reviewed event in a guarded transaction
and preserve an operator audit record. Do not delete immutable order records.

Rollout order: private staging backup and restore rehearsal; forward migration
009 with application-only RLS/grants; deploy the matching handler and scheduled
worker; verify fast signed acknowledgement, scheduled completion, concurrent
retries and recovery. Older application revisions accept the additional migration,
but a rollback that removes the worker must not strand queued events. Drain the
inbox before that rollback or retain the worker until all pending work is handled.

The synchronous B31 rehearsal successfully completed a real Razorpay test payment
and its two provider callbacks. The first callbacks took 9.155 and 10.248 seconds;
two later webhook requests completed in 568 and 506 milliseconds, consistent with
provider retries. Their event IDs were not present in application logs, so those
later requests alone do not prove which event was retried. This latency prompted
the durable inbox change. Netlify rejected changing the isolated site's function
region from Ohio to Singapore with `You cannot edit functions regions`; no plan
or billing change was made. Queue deployment acceptance remains pending until
recorded in the B31 evidence.
