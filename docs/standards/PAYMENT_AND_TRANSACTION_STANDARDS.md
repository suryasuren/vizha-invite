# Payment and transaction standards

Applies to checkout, order creation, provider verification, webhooks, recovery, paid status, refunds, cancellations, purchase history and fulfilment eligibility throughout the application.

## Current implementation boundary

The inspected payment configuration accepts Razorpay **test mode only**. Verified payment/refund state handling, immutable commerce records, a webhook inbox and recovery tooling exist. This does not establish a complete customer-facing refund/cancellation workflow or production financial acceptance. Standards below apply to each operation before it is enabled.

## Monetary and purchase invariants

Public support contacts are owned by `src/lib/support.ts`: the owner supplied the current email and WhatsApp number on 6 December 2026. Policy pages and the footer reuse that source. Contact links open the customer's mail or WhatsApp application; they do not create an internal request record or imply a completed review.

The owner confirmed on 6 December 2026 that **every refund and cancellation requires manual review**. Use the existing customer-support contact path. A request, support acknowledgment or review approval must never itself mark an order cancelled or a refund completed. Record the reviewer, decision, order/payment identity and provider reference before an operator initiates an approved operation. Authoritative provider verification still controls recorded financial outcomes. No automatic refund/cancellation initiation endpoint is currently implemented; live processing and a durable review ledger remain release requirements before enabling those operations. Test payments move no real money.

Use integer paise and explicit INR currency. Parse decimal input without floating-point rounding surprises. Server-side availability, variant, quantity, discount and tax rules determine the authoritative quote. Treat client totals as previews; changes require a clear review/recovery path. Business/tax configuration must be confirmed by the responsible owner; a value in code is not evidence of legal correctness.

Persist immutable order-item snapshots, template revision/content, amounts and transaction references. Catalogue edits must not rewrite historical purchases. Reconcile subtotal, discounts, tax, shipping where applicable, refund allocations and final payable totals. Do not invent shipping cost or accept unsupported fulfilment formats.

## Lifecycle and failure coverage

| Transition / event                | Required behavior                                                                                            |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Initiation                        | Validate account, profile/cart, availability and quote; allocate stable order/attempt identity               |
| Authorization / capture           | Trust provider-verified amount, currency, order binding and captured status only                             |
| Browser success or failure        | Treat as a request to verify, not the financial fact itself                                                  |
| Pending / timeout / disconnect    | Preserve uncertain state and recover from the existing order before considering a new charge                 |
| Repeated callback/webhook         | Verify signature and process idempotently; duplicate/out-of-order events cannot regress settled facts        |
| Failed provider/database boundary | Retain enough identity to reconcile partial success; avoid duplicate orders/charges                          |
| Paid                              | Commit verified facts atomically; derive eligible fulfilment work from committed purchased snapshots         |
| Full/partial refund               | Authorize, verify provider outcome, constrain cumulative refunds and reconcile line/order allocations        |
| Cancellation                      | Distinguish before payment, paid but unfulfilled, and in-flight delivery; coordinate financial and job state |
| Dispute/chargeback, if supported  | Preserve immutable evidence and explicit operational ownership; never silently treat as ordinary success     |

## Provider and worker safety

Use bounded provider calls, signed webhooks, unique event/payment references and persistent idempotency where the provider supports it. Separate test/live resources and secrets. Secret rotation must preserve delayed-event verification only for a bounded reviewed window. Never store PAN, CVV or banking credentials.

A timeout after sending a payment/refund/delivery request may mean the side effect occurred. Reconcile before replay. Refund/cancellation races must not allow an ineligible order to begin new delivery; uncertain sends need explicit resolution. An accepted email-provider request is distinct from confirmed inbox delivery.

Test invalid signatures, duplicate/reordered events, partial refunds, races, provider outages, transaction rollback and recovery. Use the [payment recovery runbook](../production-engineering/payment-recovery.md), [webhook operations](../production-engineering/webhook-operations.md) and [delivery recovery](../production-engineering/delivery-recovery.md). Activate live behavior only with environment-specific acceptance and a workable rollback/reconciliation plan.
