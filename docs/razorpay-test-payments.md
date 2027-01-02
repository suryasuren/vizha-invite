# Razorpay Test Mode integration

This is a one-time digital-invitation payment integration using Razorpay Standard Checkout. It deliberately rejects live keys. Test payment success records the simulated purchase. [Staging invitation tests](production-engineering/delivery-recovery.md#staging-invitation-tests) can email personalized JPEGs and a PDF for a card or a 1080p MP4 for a video to one explicitly enabled, verified test account. Other test purchases do not start delivery. It is not a certification or approval for live payments.

## Local setup

Configure the server-only variables in `.env.local`, using `.env.example`. Never prefix secrets with `NEXT_PUBLIC_`. `RAZORPAY_KEY_ID` must start with `rzp_test_`, and `RAZORPAY_MODE` must be `test`. Use `PAYMENT_STORE=local` on localhost. This writes encrypted records to ignored `.payment-data/`; do not delete it to retry a pending payment.

Generate `PAYMENT_DATA_KEY` and `RAZORPAY_WEBHOOK_SECRET` independently with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. The data key must remain stable to read previous orders. Store it securely with backups. The webhook secret is different from the API secret.

Run `npm run payments:check` for a local readiness check, or `npm run payments:check -- --remote` to validate the test credentials through a read-only Razorpay request. Neither prints secrets. A configured webhook secret does not mean a webhook has been registered in the Dashboard.

Start the app, add an invitation, save contact details, and choose **Review order → Pay … · Test mode**. The gateway script loads only when payment is requested. If the native Next.js compiler is missing on your machine, `npm run dev -- --webpack` and `npm run build -- --webpack` are supported local alternatives.

## Dashboard and deployed test setup

1. Keep the Razorpay Dashboard in **Test Mode**. Configure automatic capture in the account's payment capture settings. Authorization alone is not treated as payment success by this application.
2. In the Render service environment, configure the test credentials, `PAYMENT_DATA_KEY`, and `RAZORPAY_WEBHOOK_SECRET`, with `PAYMENT_STORE=postgres`. Set the correct `SITE_URL`. Do not deploy `.env.local`. Never use local storage on a hosted server: its disk is ephemeral.
3. Deploy the application to the intended HTTPS test origin. The store uses the environment's PostgreSQL `object_store` table with atomic conditional inserts and AES-256-GCM encryption. It survives deploys and isolates namespaces by API key ID. Check storage from the deployed runtime before accepting test orders.
4. Add a Test Mode webhook in Razorpay for `https://YOUR-TEST-HOST/api/payments/webhook/` (include the trailing slash). Use the exact configured `RAZORPAY_WEBHOOK_SECRET`. Select `payment.captured`, `payment.failed`, `order.paid`, and optionally `refund.processed`.
5. Verify an actual webhook delivery in the Dashboard after a test checkout. Localhost cannot receive Razorpay webhooks directly. A local signed-payload test does not establish end-to-end delivery from Razorpay.
6. Use a test bank's **Success** and **Failure** buttons or the test card details in the official documentation. Payment-method availability is controlled by the merchant account and Razorpay; the preference on the cart is not a promise that every method is enabled. Never enter real bank/card credentials for this test.

No deployment or Dashboard webhook registration is performed by editing this repository. A hosted test rollout still requires those steps.

## Payment trust and recovery

- The server looks up product IDs in its own catalogue, rejects unknown/printed products, validates contact details and coupons, and computes integer paise totals. Existing 18% GST display policy is retained for tests. Client totals and product prices never determine the charge.
- An HttpOnly, SameSite guest cookie binds order operations to the browser. HTTPS adds Secure. Same-origin checks, bounded request bodies and persistent per-session throttles guard the JSON endpoints. Card numbers, CVVs, bank credentials and UPI credentials go directly to Razorpay's hosted checkout.
- A deterministic request fingerprint and atomic creation claim prevent repeated requests from creating multiple provider orders for the same snapshot. Both the invitation snapshot and billing details are encrypted before persistence.
- If creation times out after Razorpay accepted it, retry looks up the original receipt and recovers that order. It does not blindly repeat the Orders POST. If no matching order is found, the checkout stays pending for two minutes after the latest attempt; after that, a retry may create the order again only by winning a create-only attempt record, and only while Razorpay still reports no order with that receipt. At most three creation attempts are made per checkout fingerprint; after that, or if the receipt matches more than one order, it remains pending for operator investigation. Do not delete claims or attempt records without checking the Dashboard. Retrying unchanged drafts after a confirmed payment returns the existing result.
- The callback verifies HMAC-SHA256 using the stored server order ID and the API secret, with constant-time comparison. It then fetches the payment and order from Razorpay, validating their IDs, amount, currency, receipt, captured status, paid status, and paid/due amounts. A signature alone never confirms capture.
- **Check payment status** and automatic reload recovery fetch authoritative provider state if a tab closes or the handler fails. A pending authorization instructs the buyer not to pay again. Failed attempts can retry the same Razorpay order. Cart drafts remain available throughout.
- Webhooks authenticate the original request bytes before JSON parsing using the separate webhook secret. The `x-razorpay-event-id` is recorded after successful processing. Duplicate or out-of-order notifications reconcile current provider state, and cannot downgrade a captured-payment audit record. Temporary failures return non-2xx so Razorpay retries. The paid record is a test audit record, not a live entitlement; refunds are checked from current API state.
- During webhook-secret rotation, retain the old value temporarily as `RAZORPAY_WEBHOOK_SECRET_PREVIOUS` for delayed retries. Rotating the API key changes the store namespace: preserve old credentials/storage for pending-order reconciliation before rotation. Plan retention/cleanup of test orders, events, and rate-limit records; do not remove unresolved payment evidence.

## Validation

Run `npm run test:unit`, `npm run test:payments`, `npm run lint`, `npm run typecheck`, and a production build. Unit tests cover forged signatures, amount/currency/owner mismatches, uncaptured payments, retries, encrypted atomic storage, failed payments, refunds, webhook replay and ordering, request limits, and configuration failures. Browser tests use mocked Razorpay responses and never send money or email. Separately complete a real **Test Mode** transaction and verify its captured/paid state through the API and Dashboard.

Live rollout is a separate change: merchant approval, the real tax/invoice policy, production authentication and entitlements, durable delivery jobs and download storage, reconciliation/monitoring, HTTPS callback behavior for embedded browsers, refund/dispute operations, and a reviewed live-mode switch are still required. Live acceptance cannot be enabled by swapping in a live key in this integration.

## Official references

- [Razorpay Standard Checkout integration](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps/)
- [Razorpay integration best practices](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/best-practices/)
- [Webhook validation, duplicates and event ordering](https://razorpay.com/docs/webhooks/validate-test/)
- [Order receipt lookup](https://razorpay.com/docs/api/orders/fetch-all/)
