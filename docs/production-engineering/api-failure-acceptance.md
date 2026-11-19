# API validation, statuses and failure acceptance

Checklist items 376, 381, 384 and 385 have passed their recorded implementation and isolated-staging acceptance criteria. The deployed application revision is `c9cc5ca0ec3f78388f7c7916d585d8bcb46e6a94`; the final normal deployment is `6afecbe0d5c20d7ce0a9d2a3`. Item acceptance does not approve the whole product for release. [B32 evidence](evidence/b32.json) records the checks, artifact digests and remaining release boundaries.

## Boundary changes

`contractJSON` now validates HTTP status as well as the serialized body: ordinary success DTOs use 200, readiness is 200/ready or 503/unavailable, and errors use the central code/status registry. Serialization, unknown schema names, invalid DTOs and conflicting statuses all fail closed with a typed, redacted response-contract error. The request logger preserves the public correlation reference and emits a finite failure classification. An operator log check detects this category without printing log content and treats absent evidence as incomplete.

The hosted rejection suite covers oversized authentication and webhook bodies, malformed JSON/UTF-8, method restrictions, query errors, origin checks, spoofed forwarding headers and forged sessions. No scenario sends an email or creates a payment. A local HTTP provider fixture checks stalled headers, stalled bodies, disconnected sockets, provider 503, transport cancellation, no automatic POST replay and subsequent healthy recovery.

## Hosted rehearsal containment

`tests/fixtures/api-failure-handler.mjs` uses the actual shared response serializer, observability wrapper, body reader, provider client and payment failure translator. Its provider responses are synthetic; it never invokes a real provider or database. The fixture is not an application route and is excluded from ordinary deployment.

For isolated staging acceptance only, an ephemeral Netlify function can wrap that fixture with an unpredictable authorization token. Guard the exact isolated site and staging/test configuration, deploy it temporarily, exercise each finite scenario, and inspect provider logs for matching request references. Remove the wrapper, rebuild/deploy the normal artifact, verify the fixture returns 404, and repeat ordinary API probes. Keep tokens and raw logs in private ignored files; retain only redacted evidence. Record the temporary artifact explicitly, since its extra function differs from the ordinary application artifact.

## Deadline and ingress boundaries

The application's body reader allows 15 seconds, Razorpay headers and body share a 12-second deadline, and PostgreSQL connection/statement limits are 5/15 seconds. These are per-operation limits; sequential operations do not establish a whole-request deadline.

Netlify documents a 60-second synchronous function execution ceiling and a 6 MB buffered payload ceiling, with lower effective capacity for base64-encoded binary payloads. These host limits do not prove the application's status contract survives a platform timeout, and the body-reader timer starts when the application receives the stream. Pre-function slow uploads require separate hosted verification. [Netlify function configuration](https://docs.netlify.com/build/functions/configuration/)

Do not add an uncancellable `Promise.race` around writes to return an apparent timeout while a payment or database mutation continues untracked. Whole-request cancellation and uncertain-outcome recovery must be designed together. The existing idempotency, reconciliation and webhook inbox evidence remains applicable within its recorded scope.

A follow-up bounded incomplete-upload probe received host HTTP 408 after 60,464 ms, before the 70-second client stop. The temporary edge experiment also received the body after upload buffering, so no ineffective edge wrapper was retained. The measured boundary is the host's idle-upload handling, not a guaranteed maximum duration for an upload that keeps making progress. Application byte limits, browser deadlines and host execution limits remain separate controls.

The deployed global ingress rule is 240 requests per 60 seconds per domain/client IP, in addition to account/action quotas. Provider postprocessing logs confirm the final rule. A bounded, paced probe passed 33 assertions: cross-path shared enforcement, validated JSON 429, Retry-After, empty HEAD responses, spoofed forwarding-header rejection and automatic healthy recovery. The threshold rehearsal used a temporary static target to avoid unnecessary database or rendering load; the normal deployment retains the identical rule/function and removes that target. Enforcement can lag, so this is not an exact request counter.

Earlier 600-request experiments reached platform 403 or transport failure before a useful application 429. Those failures are retained. The final 240-request rule and slower probe passed without disabling or bypassing the platform controls. Arbitrary platform DDoS denials can still be non-JSON; the browser handles transport errors without replaying mutations.

## Acceptance results

- Clean backend CI: 156 unit tests, 72 PostgreSQL tests, desktop/mobile production journeys and all six HTTP, contract, recovery, deadline, security and bounded-load suites pass. OpenAPI and security CI pass.
- Final hosted checks: 443 authorization/input assertions, 64 existing paid-test-order assertions, 21 edge, 20 rejection and 24 catalogue assertions pass. No new payment, refund or real email was sent.
- Retained deployment compatibility: 152 assertions pass across rollout, native rollback and restoration, with browser cache disabled and fixture cleanup verified.
- Hosted shared-module fault fixture: 26 assertions cover malformed/oversized/disconnected/stalled provider replies, safe failures, no automatic provider POST replay and recovery. All 25 expected function-log references were collected, including the three deliberate contract alarms. The temporary function was removed from the normal deployment.
- Actual final session route: 19 assertions pass after temporarily invalidating the stored email of one generated account. The response becomes a safe correlated 503, the live provider log records exactly one response-contract failure without private values, and restoring the data returns 200 with a healthy log event. The generated account/session/OTP data was removed.
- Existing B31 real Razorpay test recovery evidence remains applicable to unchanged payment service/provider/store code: seven assertions prove recovery of a lost real order-create response with one create attempt and no payment. That rehearsal used a private local encrypted store, not hosted storage; it is not relabelled as a new hosted failure test.

The post-deployment log check is verified, including missing-reference rejection. It is not a configured continuous monitoring service. Historical exports omitted healthy events, so acceptance uses a live subscription started before the probes. Broader retention, alert delivery, sustained capacity, final-domain promotion and live-payment release remain separate release requirements. Existing mobile performance release failures are not waived by API acceptance.
