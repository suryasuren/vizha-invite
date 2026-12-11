# Product architecture

Scope: the entire application. Last source review: 4 December 2026. This document describes implementation boundaries; deployed service activation must be verified separately.

## Runtime and ownership

The package uses Next.js App Router, React, TypeScript and existing JavaScript controllers. Node.js serves APIs; PostgreSQL stores application records. Better Auth uses a Kysely PostgreSQL adapter; application services use bounded `pg` pools. Zod defines API contracts and a generator produces browser validators. Version pins live in `package.json` and the lockfile.

| Boundary                          | Source                                                                              | Responsibility                                                             |
| --------------------------------- | ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Routing/document/security headers | `src/app`, `src/proxy.ts`, `next.config.ts`                                         | Page composition, metadata, CSP, redirects and server-capable hosting      |
| Shared frontend infrastructure    | `src/components`, `src/lib`                                                         | Shell, lifecycle disposal, HTTP, notifications, loading, fonts and motion  |
| Storefront and catalogue          | `src/features`, `src/server/commerce/catalogue.ts`                                  | Product discovery, categories and approved previews                        |
| Personalization and Studio        | `src/features/personalization`, `src/features/studio`                               | Wording, languages, editable layers/pages and validated snapshots          |
| Identity and account              | `src/server/auth`, account/login features                                           | OTP, database sessions, profiles and authorized history                    |
| Cart and checkout                 | `src/features/cart`, `src/server/commerce`                                          | Committed cart state, version conflicts, quotes and order snapshots        |
| Payments and webhook processing   | `src/server/payments`, `src/server/jobs/payment-webhooks.ts`                        | Provider verification, persisted payment facts, webhook inbox and recovery |
| Delivery and downloads            | `src/server/delivery`, `src/app/downloads`, `scripts/operations/delivery-worker.ts` | Job claims, rendering, email, private archives and authorized access       |
| Customer photos                   | `src/server/uploads`                                                                | Owned private files, integrity manifests and cleanup                       |
| Admin                             | `src/features/admin`, `src/server/admin`, `src/app/admin`                           | Restricted source-template management; one module today                    |
| Database                          | `src/server/database`                                                               | Schema, migration history, transactions, environment identity and grants   |
| Operations                        | `src/server/operations`, `src/server/maintenance`, `scripts`, `.github/workflows`   | Monitoring, cleanup, backup/restore, acceptance and release automation     |

## End-to-end customer data flow

1. **Discover:** the storefront requests approved catalogue data from the server. PostgreSQL products, variants, categories and template revisions provide the authoritative records. Public presentation assets are separate from private customer data.
2. **Personalize:** quick personalization edits wording; Studio maintains its layered document and page state. Validated snapshots preserve language, selected design, editor origin, fonts, images and pages. Temporary editor state is not a committed cart.
3. **Sign in:** the authentication API sends and verifies an email OTP. Better Auth creates database-backed sessions. Account/profile APIs and commerce requests check the verified identity and, where required, onboarding completion.
4. **Save cart:** authenticated writes persist committed snapshots in PostgreSQL. Expected versions/revisions reject stale edits. The browser shows success after acceptance and restores saved content when editing again.
5. **Review and pay:** client totals are previews. The server resolves the saved cart, availability and authoritative prices, computes integer-paise totals, and records immutable order items before processing verified provider outcomes. Current payment configuration accepts test mode only.
6. **Reconcile:** verified callbacks/webhooks and recovery operations update payment/order facts. The durable webhook inbox handles retries and duplicate events; the browser is never payment authority.
7. **Fulfil:** delivery-job code derives work from verified eligible paid orders and purchased snapshots. Leases, attempts, prepared payload identity and uncertain-send handling prevent unsafe resend. Worker code/configuration existing does not prove a live worker is enabled.
8. **Access later:** account/history and private download handlers enforce current ownership or the endpoint's explicit authorization policy. A catalogue edit must not alter an already purchased invitation.

## Admin and publication flow

Admin uses the existing verified email session plus an explicit environment-specific email allowlist. Its APIs repeat authorization, origin and rate checks. A PSD upload stores private bytes and a database manifest; atomic completion creates a **draft** product, category association and priced variant. The admin preparation step verifies source integrity and reuses an exact approved source revision or converts supported PSD layers. After preview review, publication atomically installs an immutable template revision and activates the existing category-linked product. Unsupported conversion remains a private draft. See [publication](INVITATION-PUBLICATION.md) and [admin operation](admin.md).

## State and storage authorities

| Data                                                | Authority / boundary                                                    |
| --------------------------------------------------- | ----------------------------------------------------------------------- |
| Identity, sessions, profiles                        | PostgreSQL through authenticated server APIs                            |
| Committed carts, order items, financial facts       | PostgreSQL; purchased snapshots are immutable                           |
| Catalogue metadata and revision pointers            | PostgreSQL; publication through controlled backend/operator operations  |
| Standalone Studio drafts, shortlist and preferences | Existing browser-local feature stores; not payment/cart authority       |
| Temporary cart-editor work                          | Bounded memory until the API accepts a save                             |
| Checkout contact preferences                        | Existing tab-scoped storage; not proof of account identity              |
| Payment/provider recovery records                   | Configured encrypted payment storage plus PostgreSQL commerce facts     |
| Prepared delivery payloads                          | Worker-configured encrypted storage with retained-key handling          |
| Customer photos, paid archives, original PSDs       | Separate private storage purposes and access policies                   |
| Public covers, fonts and rendering artwork          | Approved public/versioned assets; never personalized content by default |

Private responses must not enter shared public caches. Immutable public assets may be cached; mutable catalogue metadata needs deliberate invalidation/versioning. Storage resources and credentials remain separated by environment and purpose.

## Deployment boundaries

The existing application is one modular Next.js runtime with separate worker/operator responsibilities; it is not a static-only website. It is hosted on Render (`render.yaml`); CI workflows exist in the repository. The top-level `admin/` directory is an operating guide for the admin module, not an independently deployable application. See [deployment](PRODUCTION_DEPLOYMENT.md) for application-wide activation gates.
