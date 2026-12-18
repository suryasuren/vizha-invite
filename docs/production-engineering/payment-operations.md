# Payment operations and release gates

## Current boundary

The payment integration, recovery worker and staff review screen are for staging tests. Production checkout and webhook ingress remain blocked. Never switch keys to bypass those guards. Customer email requires separate production activation. Local validation uses isolated PostgreSQL, simulated Razorpay responses and fake mail transport.

## Before staging rollout

1. Verify environment identity, take a database backup and review forward migration `017_payment_operations.sql` with the role grants in the migration runner. Apply through the existing migration process before deploying the matching build. The new schema is required for the release health check, refund reviews, jobs and inbox event types. No historical purchase snapshots are changed.
2. Use a dedicated Razorpay test account and signed HTTPS webhook endpoint at `/api/payments/webhook/`. Subscribe to payment.authorized, payment.captured, payment.failed, order.paid, refund.created, refund.processed, refund.failed, refund.speed_changed and payment.dispute events for created, action_required, under_review, won, lost and closed. Check webhook signatures, replay and out-of-order delivery on staging. Confirm the account has access to the required read APIs.
3. Start the scheduler with `VIZHA_SCHEDULER=true`. Configure the existing operations monitor, allowlisted alert recipient and alert delivery. Verify actual arrival of a payment_review alert and a recovery notification. Use an independent heartbeat to detect downtime of the scheduler itself. Keep customer mail disabled in staging.
4. Run the scenarios below against the deployed test environment. Compare provider IDs, amounts in paise, order history, invoice and delivery eligibility. Verify the worker can drain peak volumes and recover after restart. The current batch checks up to four orders and four inbox entries per minute.
5. On rollback, pause checkout and the affected workers, retain all financial records and queues, and preserve signed events. Older workers cannot process the new event types. Restore a compatible worker before resuming, then reconcile missing provider updates by reference. Never replay a payment or refund write on the basis of a timeout.

## Support and finance

- Review exceptions at `/admin/payments/` with a verified staging administrator account. Search with the order ID. Keep original customer contact in the existing support channel. Use an opaque helpdesk ticket, a reason, exact paise and the affected item or an order credit. Never enter card details, secrets or customer contact data as references.
- Record a decision once. An approval reserves available funds. A full line reservation or approved cancellation holds affected pending delivery. Verify any delivery already in progress separately. Review existing refunds and disputes in Razorpay before issuing an approved refund manually. Use the review UUID as the Razorpay refund receipt and verify the payment ID and amount. If the provider interface cannot accept that receipt, stop and reconcile with finance. The app never sends a refund POST.
- For an unclear result, search the provider first. Check the verified refund ID, amount, receipt and status. Escalate mismatches, unlinked credits, disputes and failed refunds to finance. Record resolution and references in the support ticket. A fresh refund needs a new review after the previous attempt is confirmed failed. Never promise bank credit on the basis of a processed event. Track chargeback evidence and deadlines in Razorpay.
- If a debit is uncertain, advise the customer to avoid another payment. Check the original order, all attempts and any automatic reversal. Only a verified capture can grant access. An uncaptured reversal never grants access. Escalate unresolved cases and check the worker backlog before intervening.
- Compare the previous seven IST dates with the provider. The worker reads one due day per run and revisits days as settlement data changes. It flags missing references, mismatched amounts, unsettled entries and unsupported transaction types. Inspect duplicate or incomplete reports and oversized days manually. Check older periods after an outage. Finance must independently match settlement transfers to bank credits. No payment state changes are made from a settlement report.
- Customer notices use a durable queue and a stable message key. A lost acknowledgment is held for investigation. Verify the email provider history before any manual resend. Acceptance by a provider does not establish inbox delivery.

## Release evidence

Local checks cover delayed authorisation, verification outage, account ownership, duplicate review decisions, item access, a provider reversal, over-allocation, settlement mismatches and ambiguous sends. Run `npm run test:unit`, `npm run test:backend`, `npm run test:quality -- payments account`, type checks, lint, schema and API checks after changes.

The payments owner must review the production-specific key, account and storage separation, access controls, capture settings, worker capacity, dispute evidence, financial reconciliation, recovery and alert ownership. Verify refund receipts, settlement availability, actual customer notifications, delivery and bank reconciliation before launch. This release does not activate live processing.

See Razorpay’s [late authorisations](https://razorpay.com/docs/payments/payments/late-authorisation/), [refund events](https://razorpay.com/docs/webhooks/refunds/), [dispute events](https://razorpay.com/docs/webhooks/disputes/) and [settlement reconciliation](https://razorpay.com/docs/api/settlements/fetch-recon/).

## Staging reconciliation after migration 017

The test worker checks the [Razorpay dispute list](https://razorpay.com/docs/api/disputes/fetch-all/) every 15 minutes while the service is running. It matches each dispute against the recorded capture, currency and amount. A failed or interrupted scan can retry after two minutes. Check the provider directly if a scan fails, exceeds five pages or is over 20 minutes old. Open and lost disputes still require staff review. The worker never accepts or contests a dispute. A sleeping host needs independent monitoring.

On 18 December 2026 an encrypted backup passed a restore rehearsal before the staging repair. Ten missing encrypted records were reconstructed from immutable order snapshots after matching checkout fingerprints, verified owners, receipts and Razorpay test data. Two exhausted callbacks were verified again with their original attempt counts and payload hashes retained. An unpaid synthetic delivery fixture had its scheduled check archived and retired. Audit evidence is in the private staging object store under `staging-recovery-017`.

One processed test refund from before migration 017 had no review receipt. Its provider payment, refund amount and settlement were independently matched. The review queue requires both the recorded verification digest and a matching settlement for this historical exception. A mismatch reopens review. No refund approval was created. This exception cannot apply to live orders.

## Payment rehearsal on 19 December 2026 IST

Staging ran `04ca905`. Read-only checks found 16 test orders, 21 processed callbacks, no verification retries and a passing monitor. All eight stored report days had completed. The seven most recent dates (12–18 December) contained seven payments and one refund, matching a net test settlement of ₹1,777.18. Of 13 staging captures, nine appeared in the two available provider settlements and four from 18 December had no settlement line yet. Recheck those four after the next settlement.

The older 17 November test settlement total also matched its provider lines. Two ₹293.82 test captures on 14 November predate the earliest user and order in this database. They have no local order match. Keep these references separate from current orders pending historical review. No records were fabricated or changed.

Local verification ran `npm run test:unit` (336 passed), `npm run test:backend` (110 passed), `npm run test:quality -- payments account`, `npm run typecheck` and `npm run lint`. The isolated database covered late dispute events, missing or mismatched settlement lines, concurrent notification workers and rate-limit recovery. One synthetic payment notice used the test email transport and the allowlisted recipient confirmed inbox arrival. The test account returned no actual disputes. Real chargebacks, bank credits and the production notification worker remain unverified.
