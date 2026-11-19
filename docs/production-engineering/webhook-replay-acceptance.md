# Webhook replay acceptance (409)

B34 is in progress. Completion requires observed Razorpay Test Mode retries, delayed/out-of-order delivery, a genuine refund callback, and singular durable business effects. Synthetic requests alone do not close this item.

The temporary harness wraps the existing native webhook handler on the isolated site only. Its exact generated-order control expires after 15 minutes. Other orders, invalid signatures and expired controls delegate to the original handler. It holds `payment.captured` while allowing `order.paid`, loses one acknowledgement after durable acceptance for each paid/refund event, and lets Razorpay initiate retries. The test records only event identity, type, payload digest, timestamps and response outcomes in a private store; it does not retain raw bodies or signatures. The application performs authoritative provider reads and the existing scheduled worker processes its durable inbox.

The first no-build deployment reused the prior packaged function. Its generated purchase processed normally and is excluded from retry evidence; its test session was revoked and financial records retained. A rebuilt artifact was checked for harness inclusion. A harmless signed unsupported event then proved the deployed harness was active before the fresh payment. This probe is excluded from genuine provider evidence.

After the rehearsal, restore the retained B33 artifact, remove the control and revoke generated sessions. Keep financial records, inbox descriptors and immutable event receipts. Publish redacted evidence and mark completion only after every required case passes. Do not merge, enable live checkout or change the product UI as part of this work.

Razorpay documents automatic retries after non-2xx responses, duplicate delivery and possible reordering. Manual replay of an old event requires a support request; this rehearsal uses automatic delivery retries instead. See [webhook best practices](https://razorpay.com/docs/webhooks/best-practices) and [webhook FAQ](https://razorpay.com/docs/webhooks/faqs).
