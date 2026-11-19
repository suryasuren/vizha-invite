# Isolated staging webhook secret rotation

Rotate only the existing webhook for `https://vizha-readiness-1a7b6313.netlify.app/api/payments/webhook/` in Razorpay Test Mode. Preserve its four event subscriptions and enabled state. Live keys, other webhooks and the product site are outside this rehearsal.

Generate a new secret privately. Before changing Razorpay, deploy it as `RAZORPAY_WEBHOOK_SECRET`, retain the existing secret as `RAZORPAY_WEBHOOK_SECRET_PREVIOUS`, and set `RAZORPAY_WEBHOOK_SECRET_PREVIOUS_EXPIRES_AT` to an ISO UTC timestamp 25 hours ahead. Verify signed requests using both secrets before saving the provider setting. Never display the secrets or put them in command arguments or Git.

The previous secret requires a valid absolute deadline at most 26 hours ahead. It is ignored at and after that deadline without disabling the current secret. This prevents an old secret from remaining accepted indefinitely if an operator misses manual cleanup. The unit regression checks the exact cutoff, continued acceptance of the current key, malformed dates and excessive grace windows.

After saving the provider setting, complete a generated test purchase and observe genuine signed callbacks in the durable inbox before calling application verify/status recovery. Check that each event completes once, financial effects remain singular and no test fulfilment is queued. Keep the original secret available for the remaining retry window; remove its expired environment values during the next routine configuration update. Do not shorten the grace period merely to finish a test.

If the provider change fails, keep accepting the original secret and restore the original provider setting before reverting application configuration. Never remove both working secrets. Preserve immutable event receipts and financial records; revoke only the generated fixture's authentication session after verification.

[Razorpay retries failed deliveries for up to 24 hours](https://razorpay.com/docs/webhooks/best-practices) and [old retries require the original secret](https://razorpay.com/docs/webhooks/validate-test). The 25-hour grace includes a margin. Project notifications use `vizhainvites2026@gmail.com`, as selected by the owner.

B33 completed the provider update and genuine callback rehearsal. Both captured/paid events finished once in about 56 seconds, before browser verification; no test fulfilment was queued. The previous secret retires automatically at **2026-11-20T12:40:53.298Z**. The final artifact `6afee379a08c6187ab93c844` and retained artifact `6afee0733edb653492f1a4a5` both passed current/previous-signature and readiness probes during an actual restore/recovery rehearsal. See `evidence/b33.json`.
