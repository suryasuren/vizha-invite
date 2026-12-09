# Backend engineering standards

Applies to all APIs, commerce/authentication services, provider integrations, worker jobs, scheduled functions and operator commands.

## Service and contract boundaries

Route handlers own transport concerns: identity, authorization, origin checks, rate policy, bounded input and safe responses. Services own domain validation and transactions; storage/provider adapters own bounded external I/O. Reuse the existing runtime, pool, error, observability and contract infrastructure rather than introducing redundant service layers.

Shared schemas and operation definitions generate [OpenAPI](api/openapi.json) and browser validators. Update source definitions first and regenerate artifacts together. Specify required inputs, ownership, pagination, error codes, retry semantics, body limits and deadlines for each operation. Clients must handle non-JSON platform failures as well as typed application errors.

## Authorization by operation

| Operation family                 | Required boundary                                                                        |
| -------------------------------- | ---------------------------------------------------------------------------------------- |
| Public catalogue / health        | Explicitly public fields only; bounded queries and request limits                        |
| Session / OTP                    | Existing verified-identity flow, secure cookies, recipient/cooldown/attempt controls     |
| Profile / cart / history         | Verified account, owner-scoped database access, profile-completion checks where required |
| Checkout / payment recovery      | Account/order ownership, server-resolved quote and provider-verified facts               |
| Webhook ingestion                | Provider signature, bounded payload, replay/event identity; never browser authority      |
| Paid downloads / customer photos | Endpoint-specific entitlement or ownership before private bytes are read                 |
| Admin templates                  | Verified session plus explicit admin membership on every request                         |
| Workers / operator commands      | Purpose/environment credentials, verified target identity and bounded work               |

Require the exact configured Origin on browser-initiated mutations. Do not apply a browser-cookie policy to provider webhooks in place of signature verification. Validate all input server-side; an authenticated caller is still untrusted. Never accept object paths, financial status or ownership from the browser as authority.

## Reliability and resource limits

Use meaningful status codes: validation errors, unauthenticated/forbidden access, inaccessible resources, conflicts, rate limits and unavailable dependencies remain distinct. Private responses are non-cacheable; public cache keys include all relevant query/representation inputs. Do not expose raw provider messages, SQL or secrets.

Bound input bytes, decoded uploads, query pages, connections, outbound calls, retries and queue batches. Select only needed fields; prevent N+1 access patterns. Reuse pools per process and always release transactions/connections. Avoid slow provider calls inside locked financial transactions.

Database identity verification coalesces overlapping checks only when the pool and expected role/environment/instance all match. Successful and failed results are discarded immediately after completion; later requests verify again. This does not cache authentication, profiles, authorization or financial facts. Cart responses omit duplicate catalogue template documents when every saved item already owns its document; legacy items without a resolved document retain their existing preview fallback. Empty carts skip the catalogue query entirely.

For asynchronous work, persist job identity before acknowledging acceptance. Claim with an expiring lease and token, enforce finite attempts/backoff, reject stale completions and expose dead/uncertain states for recovery. Timeouts after a side effect do not justify automatic resend or recharge. See delivery and webhook implementation for the existing leased-job patterns.

Emit correlation IDs, stable operation names, status/outcome and elapsed time. Exclude OTPs, tokens, customer documents, raw mail bodies and credentials. Track dependency failures and queue age as well as HTTP failures. Keep Staging and Production credentials, storage and identities separate.

Admin endpoint details and local settings are in the [admin guide](../admin/README.md); they are one application of these global rules.
