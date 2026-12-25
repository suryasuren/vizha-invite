# Production deployment

Applies to the complete web application, database, public/private assets, webhook handlers, delivery workers, scheduled maintenance and monitoring. This runbook is a release requirement, not a statement that Production is deployed or enabled.

## Environment and resource inventory

| Resource                        | Required configuration / acceptance                                                                                     |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Application origin and host     | Canonical HTTPS origin, DNS/TLS, Next.js-compatible server hosting, correct adapter and redirects                       |
| PostgreSQL                      | Separate environment/project/identity, runtime and migration roles, TLS, capacity/pooling and recovery                  |
| Authentication email            | Environment-specific secret/origin, verified sender, intended recipient policy and real delivery acceptance             |
| Catalogue assets                | Approved public objects, compatible immutable revisions and tested cache/asset references                               |
| Customer photos / paid archives | Private buckets, scoped reader/writer credentials, ownership/entitlement, expiry and lifecycle validation               |
| Admin PSDs                      | Configured owners, verified member permissions, private sources and upload/download integrity checks                    |
| Payment integration             | Reviewed provider mode/merchant/secrets, durable encrypted recovery store, signed webhook route and reconciliation      |
| Delivery worker                 | Explicit enablement, rendering runtime/fonts/assets, verified sender, encrypted payload keys and private archive access |
| Schedulers/monitoring           | Webhook processing, cleanup, worker schedule, queue/availability/error alerts and operational ownership                 |
| Backups                         | Coordinated database/object/key coverage, isolated restore evidence and measured recovery objectives                    |

Use `.env.example` and the source configuration validators. Never put secrets in `NEXT_PUBLIC_*`, build output, committed environment files or logs. Staging and Production must use distinct resources and keys.

## Prepare and release

1. Identify the release scope, commit, expected behavior, migration/resource changes and previous working artifact. Reconcile applicable open items in the production-engineering tracker.
2. Verify the target environment and identity before any write. Inspect current configuration and required credentials without exposing their values. `NODE_ENV=production` alone is not application-environment selection.
3. Prepare backups and a tested rollback/recovery path. Review schema compatibility, locking and backfill duration. Apply reviewed forward migrations before serving code that needs them; initialization is only for a verified empty new environment.
4. Run the relevant [QA gates](standards/TESTING_AND_QA_STANDARDS.md), including complete affected customer journeys, security and failure recovery. Run production-like performance/capacity validation for the release's workload.
5. Build with the lockfile on the Render Node.js service defined in `render.yaml` (`npm ci --include=dev && npm run build`, then `npm run start:render`). This application is not a static export; it needs the Next.js server. Exclude private sources and operational secrets from artifacts.
6. Release the reviewed artifact to the intended environment within the user's authorized scope. Independently verify database/API schema readiness, asset resolution, session/cart ownership, provider paths and worker eligibility before enabling dependent operations.
7. Perform smoke checks on public navigation, personalization/cart restoration, sign-in/history, private downloads and admin as applicable. Verify live provider paths only in their approved mode; do not send customer mail or charge money merely to demonstrate a release.
8. Observe errors, latency, pool pressure, queue age, provider failures and alerts for the release window. Record artifact/deployment IDs, configuration identity, evidence, acceptance and rollback readiness.

The existing Production guards require `APP_ENV=production`, appropriate `PRODUCTION_*` resources, a production runtime and explicit `PRODUCTION_RELEASE=true`; production migrations also use the existing explicit release invocation. Passing those guards is necessary, not sufficient, for launch. Current payment configuration remains test-only until a separate reviewed implementation/activation supports live acceptance.

## Module configuration and operations

Admin owners use `STAGING_ADMIN_EMAILS` / `PRODUCTION_ADMIN_EMAILS`. An empty owner list denies everyone. Apply migration 019 before enabling delegated template access through [Role Management](admin.md#role-management). Hosted sources use the corresponding `ADMIN_STORAGE_*` private bucket settings. Local loopback file storage is development-only. See [admin setup](admin.md) for replacing the initial email and exact module settings.

Follow the existing [backend setup](backend/implementation-plan.md), [invitation publication](INVITATION-PUBLICATION.md), [webhook operations](production-engineering/webhook-operations.md), [payment recovery](production-engineering/payment-recovery.md) and [delivery recovery](production-engineering/delivery-recovery.md). Historical statements in those records must be checked against the current environment before acting.

Use the [request logging guide](production-engineering/request-observability.md) to investigate failed smoke tests or customer reports by request ID. Check the [payment release gates](production-engineering/payment-operations.md) before activating payment operations.

## Rollback and recovery

Roll back to the known-good compatible application artifact first. Retain additive schema and user data; do not erase uploads/orders or edit migration history as a rollback shortcut. For an incompatible migration, follow the reviewed restore/forward-fix plan and account for writes since the backup.

Before resuming side-effecting workers after a rollback/restore, reconcile provider charges/refunds, webhook receipts, delivery acceptance and uncertain sends against the restored state. Confirm that required decryption keys and referenced assets are available. Document actual downtime/data exposure and recovery outcomes; a successful build or metadata-only restore does not prove recoverability.
