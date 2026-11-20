# Unit test acceptance — topic 748

The unit gate verifies the current business and safety rules without depending on live provider accounts. `npm run test:unit` discovers `tests/unit/*.test.mjs` through Node’s test runner. Both the backend and frontend workflows run it as a required step; neither uses `continue-on-error`. The frontend also runs the separate Studio domain suite.

## Behavior covered

| Area | Assertions and failure cases | Tests |
| --- | --- | --- |
| Checkout and cart | Integer-paise totals, discounts, address/consent validation, independent invitation snapshots, stale edits, removed items and storage-quota failure | `checkout`, `personalization`, `account-cart-count` |
| Payments | Server pricing, ownership/signature/currency binding, duplicate concurrent orders, uncertain responses, reconciliation, authenticated and replayed webhooks, bounded provider bodies and no unsafe POST retry | `payments`, `payment-provider` |
| Invitation delivery | Ordered pages, preserved personalization, missing/oversized output, unsafe links, provider cancellation, private encrypted payloads, corruption and key rotation | `invitation-delivery`, `delivery-payload-store`, `delivery-render-cancellation`, `delivery-worker-config` |
| Browser lifecycle | Scope disposal, stale sessions, interrupted requests, retry bounds, backoff, startup deadlines, abandoned initialization and style readiness | `browser-scope`, `session-sync`, `http-client`, `network`, `page-initialization`, `route-styles` |
| Input and output boundaries | Request-size enforcement, malformed API contracts, hostile content, content-security policies, telemetry redaction and safe email configuration | `request-body`, `api-contracts`, `openapi`, `security-fuzz`, `content-security`, `observability`, `email-configuration`, `review-email-test` |
| Immutable website assets | Pinned origin, exact MIME/size/SHA-256, bounded transient GET recovery, shared deadline and cancellation; integrity failures, 429 and Retry-After are not retried | `website-assets` |
| Test infrastructure | Remote database rejection, required isolated database configuration, missing/blocked evidence rejection and performance-budget enforcement | `local-test-environment`, `performance-gates`, `hosted-edge-probes`, `hosted-catalogue-probes` |
| Catalogue and editor data | Shared catalogue validation and imported invitation document constraints | `catalogue-client`, `imported-template`; separate `tests/studio/domain.mjs` |

The listed names refer to `tests/unit/<name>.test.mjs`. Provider transports and browser primitives are controlled fixtures where isolation requires them. The startup tests transpile the actual TypeScript source; application type checking is a separate required step.

## Failure injection

On 19 November 2026 (Asia/Kolkata), a temporary failing test was placed in the actual discovery directory. `npm run test:unit` found it and exited 1. The fixture was removed in `finally`; the unmodified suite then passed. Redacted evidence is in `performance-results/b26/unit-failure-probe.json`. This checks the real package command rather than only a helper’s return value.

## Acceptance boundary

A successful unit step establishes the listed isolated behavior and the failure-propagating test gate. It does not certify provider delivery, hosted end-to-end checkout, whole-codebase coverage, accessibility, performance, branch protection or release readiness. Those retain separate acceptance under topics 749–751, 759 and 776–780. No coverage percentage from imported modules is presented as whole-codebase coverage. Exact verified revisions, CI steps and source digests are recorded in `acceptance-records.json`; overall workflow failures remain recorded even when the unit step succeeds.
