# Existing product analysis

Scope: the entire application. Source assessment updated 4 December 2026 from the feature directories, shared frontend guide, API contracts, authentication/payment/worker configuration, migrations, scripts and workflow inventory. This is an architecture and gap inventory, not an exhaustive line-by-line audit or a claim of current hosted status.

The [6 December implementation record](production-engineering/application-audit-2026-12-06.md) records the current directive, manual-review policy, loading/media corrections, fresh checks and open release requirements. The [4 December application audit](production-engineering/application-audit-2026-12-04.md) remains historical evidence and must not be substituted for the current run.

## Implementation inventory

| Area                     | Observed implementation                                                                                   | Evidence / verification boundary                                                                                                        |
| ------------------------ | --------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Public website           | Next.js routes, shared shell, approved artwork, route styles and metadata                                 | `src/app`, `src/components`, `docs/frontend.md`; compare screenshots when changing UI                                                   |
| Catalogue                | Product types/categories, variants, paginated queries, template revisions and asset aliases               | `src/server/commerce/catalogue.ts`, migrations 004–006; publishing requires compatible rendering assets                                 |
| Personalization / Studio | Quick wording and advanced document editing; origin-aware cart restoration                                | `src/features/personalization`, `src/features/studio`; verify six-language input and layered/page fidelity                              |
| Identity / account       | Email OTP, database sessions, onboarding and owned purchase history                                       | `src/server/auth`, `src/server/commerce/orders.ts`; password/social sign-in disabled in the existing factory                            |
| Cart / checkout          | Database-committed snapshots, optimistic version checks and server-authoritative quotes                   | `src/server/commerce/cart.ts`, `src/features/cart`; temporary/browser-local state has separate roles                                    |
| Payments                 | Razorpay test configuration, verification/recovery services and encrypted provider records                | `src/server/payments`; test-mode configuration does not enable live acceptance                                                          |
| Webhooks                 | Signature-handling code and a durable leased inbox                                                        | Migration 009, `src/server/payments/inbox.ts`, `src/server/jobs/payment-webhooks.ts`; hosted ingress and worker operation need evidence |
| Delivery / downloads     | Durable jobs, eligibility checks, worker configuration, payload/archive stores and download handlers      | Migration 007, `src/server/delivery`; uncertain sends require reconciliation, not blind resend                                          |
| Customer uploads         | Owned photo records, bounded chunks and private storage                                                   | Migration 010, `src/server/uploads`; check credentials, expiry and cleanup in each deployment                                           |
| Admin                    | Verified-session allowlist, one template module, PSD manifest, preparation, review and atomic publication | Migrations 011–013, `src/server/admin`; sources stay private, reviewed derivatives can be published                                     |
| Operations / release     | Cleanup, monitoring, backup/restore, schema/API manifests and CI workflows                                | `scripts`, `src/server/operations`, `.github/workflows`; workflow files do not prove branch protection or successful hosted runs        |

## Cross-cutting dependencies

Catalogue changes can affect editor initialization, cart restoration, quote validation, paid snapshots and delivery. Auth changes affect customer ownership, admin access, download eligibility and cross-tab private-state invalidation. Storage changes affect old references, asset compatibility, backup coverage and recovery keys. Global styles, fonts and route lifecycle changes affect every visible surface. Review these dependencies before treating a change as isolated.

## Gaps, constraints and release evidence

| Area                         | Current limitation or verification need                                                                | Required next evidence                                                                                      |
| ---------------------------- | ------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| Whole-application compliance | These standards are requirements, not a completed compliance audit                                     | Map every requirement to inspected code, test evidence or an owned open item                                |
| Visual preservation          | Admin work did not establish fresh public-route baselines for every browser                            | Baselines and comparisons for the exact public routes changed in a future release                           |
| Live transactions            | Inspected payment configuration is test-only                                                           | Reviewed live-mode implementation/configuration, reconciliation and fulfilment acceptance before activation |
| Refund/cancellation          | Verified financial-state handling exists; do not infer a complete customer refund/cancellation product | Explicit workflow, authorization, allocation, provider and retry acceptance for each supported operation    |
| Production delivery          | Worker/job code exists independently of its enablement                                                 | Worker deployment, scheduler, recipient/sender, archive, recovery and real provider evidence                |
| Storage / recovery           | Database, media, archives, source files and encryption keys have distinct recovery needs               | Coordinated backup inventory and isolated restore rehearsal with measured recovery time                     |
| Admin sources                | 300 MiB PSD limit, header validation, local development storage, operator-managed membership           | Private hosted bucket acceptance; larger-file/scanning/role-management work only if needed                  |
| Performance / capacity       | Unit/browser results do not establish production p75 or 1,000-user capacity                            | Documented workload, resource limits, sustained/spike/soak and field measurements                           |
| Accessibility / devices      | Automated checks and selected viewports are partial evidence                                           | Manual keyboard, assistive technology, zoom and supported-browser/device matrix                             |
| Policies / business settings | Repository text and example settings may contain historical assumptions                                | Owner review of actual contact, retention, delivery, tax and support settings                               |
| Documentation / dependencies | Old runbooks and evidence may describe earlier deployments                                             | Reconcile dated evidence with the actual release; review security/license/update exposure                   |

Track these items in the existing [implementation tracker](production-engineering/implementation-tracker.csv) and [acceptance records](production-engineering/acceptance-records.json), with owner, severity, evidence and closure criteria. Do not silently mark an unknown as compliant.

## Evidence already recorded

The admin implementation run recorded 249 unit tests, 87 backend tests, production build and selected admin browser checks. See [admin verification](../admin/README.md). Those results apply to that code/run and its tested boundaries; they do not establish full production readiness, all-browser conformance, live mail/payment acceptance or sustained capacity. This documentation revision does not rerun or extend those results.
