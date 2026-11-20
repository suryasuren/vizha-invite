# Webhook replay acceptance (409)

**Item 409 is complete for its recorded v1 implementation scope.** B34 verifies genuine Razorpay Test Mode retries, delayed/out-of-order delivery, a real refund callback, and singular durable business effects. Whole-product release remains unapproved. See [redacted evidence](evidence/b34.json).

The temporary harness wraps the existing native webhook handler on the isolated site only. Its exact generated-order control expires after 15 minutes. Other orders, invalid signatures and expired controls delegate to the original handler. It holds `payment.captured` while allowing `order.paid`, loses one acknowledgement after durable acceptance for each paid/refund event, and lets Razorpay initiate retries. The test records only event identity, type, payload digest, timestamps and response outcomes in a private store; it does not retain raw bodies or signatures. The application performs authoritative provider reads and the existing scheduled worker processes its durable inbox.

The first no-build deployment reused the prior packaged function. Its generated purchase processed normally and is excluded from retry evidence; its test session was revoked and financial records retained. A rebuilt artifact was checked for harness inclusion. A harmless signed unsupported event then proved the deployed harness was active before the fresh payment. This probe is excluded from genuine provider evidence.

## Verified outcomes

- The provider retried `order.paid` after its accepted response was deliberately lost. The event identity and raw-payload digest stayed identical, and the worker processed the event once.
- The user explicitly approved one INR 1 partial refund of the new generated test-card purchase. Exactly one refund POST succeeded. Razorpay marked it processed, delivered `refund.processed`, and retried that same event after a second deliberately lost acknowledgement. The application recorded exactly 100 minor units refunded.
- The older `payment.captured` event was accepted **330.82 seconds** after its first attempt, after the refund was already committed. It reconciled against current provider state and retained the refunded outcome.
- The database retained one payment, one item, one financial record, an empty originating cart and zero test fulfilment jobs. All three genuine inbox events completed once. Negative probes rejected an authenticated event-ID collision with 409 and invalid signature/missing identity with 400.
- Restoring the original B33 artifact preserved identical financial state and immutable event-receipt digests. The fault control was deleted, the cached test bundle removed, both generated purchaser sessions revoked and monitoring/readiness checked healthy. No real email, live funds or product UI change was involved.

## Retention and scope

Inbox descriptors and encrypted immutable event receipts have no implementation TTL or cleanup deletion. They are retained with the financial records; the separate seven-day operational log cleanup cannot delete them. The harness retained only private metadata, never raw provider bodies or signatures.

This is a genuine automatic-retry rehearsal with a measured 330.82-second delay and one partial refund. It is not a full 24-hour retry endurance test, a full-refund transport test or authorization to enable live checkout. The current and previous webhook-secret rules remain as accepted in B33. Manual replay after a secret's retirement requires a controlled provider/key review; never disable signature validation.

The existing runtime required no change. The committed additions are the reusable bounded fault fixture, its three unit tests, and this acceptance evidence. All 171 unit tests pass, as do relevant backend CI, API specification and security checks. The unrelated mobile performance and branch-enforcement release gates remain open.

Razorpay documents automatic retries after non-2xx responses, duplicate delivery and possible reordering. Manual replay of an old event requires a support request; this rehearsal uses automatic delivery retries instead. See [webhook best practices](https://razorpay.com/docs/webhooks/best-practices) and [webhook FAQ](https://razorpay.com/docs/webhooks/faqs).
