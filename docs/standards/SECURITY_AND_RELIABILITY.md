# Security and reliability

Applies to all customer/admin identities, APIs, media, financial operations, workers, provider integrations, secrets and infrastructure.

## Trust boundaries

| Boundary                         | Required controls                                                                                                         |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Browser → application            | Server validation, bounded input, trusted origin for mutations, contextual output escaping and CSP                        |
| Guest → account                  | Verified OTP/session lifecycle, rate/attempt limits, secure HttpOnly cookies, expiry and revocation                       |
| Account → another account's data | Owner-scoped cart/profile/history/upload queries and explicit download entitlement                                        |
| Account → administration         | Separate explicit admin authorization on every protected operation; no self-promotion through profile/client state        |
| Application → PostgreSQL         | TLS, environment identity, parameterization, least privilege, RLS and separate migration role                             |
| Application/worker → providers   | Purpose-scoped credentials, bounded transport, verified responses and controlled redirects                                |
| Provider → webhook               | Signature verification, event identity, replay/duplicate protection and durable processing                                |
| Storage → consumers              | Public/private classification, private bucket policy, ownership/entitlement and byte integrity                            |
| Build/release → runtime          | No embedded secrets/private files, reviewed dependencies, immutable artifact identity and scoped deployment configuration |

## Identity, privacy and file handling

Email ownership does not itself imply an administrative role. Preserve disabled provider/account-linking boundaries until a reviewed change introduces them. Use server sessions rather than browser-stored authentication secrets. Invalidate private client state after logout/revocation and test cross-tab behavior.

Keep customer names/photos, personalized designs, purchased exports and editable PSD originals private according to their access policy. Public covers and approved artwork are a different storage purpose. Validate file size, content signature/type, declared metadata, positions and integrity. Use server-generated keys, never user-controlled paths. Do not execute uploaded content; header validation is not malware scanning or full-format parsing.

Use separate Staging/Production resources and separate secrets for authentication, payment encryption, delivery payloads, object storage and operators. Document key rotation and recovery retention. Never log credentials, OTPs, session tokens, payment secrets or raw customer documents. Robots/noindex and obscured URLs are not access control.

## Failure and recovery policy

Distinguish rejected, retryable, terminal and uncertain outcomes. Preserve a valid committed cart or order when an external request fails. Do not replay charges, refunds, sends or other side effects without stable identity and reconciliation. Leased jobs require bounded attempts, stale-worker protection and a visible dead/uncertain recovery path.

Keep user input when recoverable, show actionable errors and bound retry loops. Maintain old template/asset compatibility for saved and purchased snapshots. Failed object cleanup should retain retryable state rather than falsely claiming deletion. Backups must cover database, objects and the keys required to restore them.

## Observability and incidents

Use correlation IDs and structured operation logs. Monitor availability, 4xx/5xx changes, request/DB latency, rate limiting, auth delivery, payment verification, webhook age, queue health, storage growth, credential expiry and render/delivery failures. Alerts need an owner, actionable threshold and tested route to the responsible operator; the presence of monitoring code is not proof of alert delivery.

Incident runbooks must define detection, containment, recovery, communication responsibility, evidence retention and review. Set and measure recovery objectives against actual backup/restore drills. Keep production credentials and data out of destructive tests. Follow [deployment](../PRODUCTION_DEPLOYMENT.md) and existing recovery runbooks before resuming side-effecting workers after restoration.
