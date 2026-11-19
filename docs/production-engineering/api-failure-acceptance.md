# API validation, statuses and failure acceptance

This work focuses on checklist items 376, 381, 384 and 385. Completion requires their existing acceptance criteria; local tests or a synthetic hosted fixture alone do not constitute complete production acceptance.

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

Hosted ingress budgets, whole-request deadlines, actual provider recovery acceptance and ongoing deployed log collection must be evidenced before closing the corresponding remaining criteria. An exported-log check is not a configured continuous monitoring service.
