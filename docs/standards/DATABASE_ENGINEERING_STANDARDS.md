# Database engineering standards

Applies to all application schemas, queries, migrations, jobs and operational database access. PostgreSQL remains the existing relational authority; introduce another database only for an evidenced requirement.

## Domain inventory

| Domain             | Main records                                                                                    | Integrity requirements                                                                                           |
| ------------------ | ----------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Identity           | `users`, `auth_sessions`, `auth_accounts`, `auth_verifications`, `user_profiles`                | Verified identity, normalized email uniqueness, session/OTP expiry and owner references                          |
| Abuse controls     | `request_limits`                                                                                | Atomic shared counters, bounded expiry cleanup                                                                   |
| Catalogue          | `product_types`, `product_categories`, `products`, `product_category_links`, `product_variants` | Stable codes, valid type/category/variant relationships, one default variant, integer price/currency constraints |
| Rendering          | `product_template_revisions`, `catalogue_asset_aliases`                                         | Immutable revisions and compatibility for saved/purchased content                                                |
| Cart               | `carts`, `cart_items`                                                                           | User ownership, validated snapshots, optimistic version checks and consistent product/variant references         |
| Financial records  | `orders`, `order_items`, `payments`, `order_item_financials`                                    | Immutable purchased snapshots, unique provider identities, consistent totals and atomic verified transitions     |
| Processing         | `payment_webhook_inbox`, `delivery_jobs`                                                        | Unique work identity, leases, retry bounds and explicit terminal/uncertain states                                |
| Private media      | `customer_photo_uploads`, `admin_template_uploads`                                              | Owner/entitlement metadata, byte/hash manifest, lifecycle and storage identity                                   |
| Audit / deployment | `account_audit_events`, deployment identity and migration/readiness records                     | Environment verification, append/preservation rules and schema checksum evidence                                 |

Consult the numbered SQL migrations for exact columns, foreign keys, checks and indexes. This table is not a substitute for schema review.

## Transactions and queries

Use parameterized SQL, bounded pools and explicit transaction release. Lock only the rows/resources required for the invariant, use a consistent lock order, and keep external work outside long-held locks where possible. Test concurrent claims, stale writes, uniqueness conflicts and retry paths. Never sacrifice immutable financial or purchased content for a convenient update.

Choose indexes from actual predicates, joins and sort order; measure plans and row counts before optimizing. Bound lists with deterministic ordering and documented pagination behavior. Avoid unbounded JSON aggregation or loading every record into memory. Review offset drift and choose cursor pagination when workload and consistency needs justify it.

## Roles and migrations

Keep runtime and migration credentials separate. Verify database environment identity, secure remote TLS, least-privilege roles, RLS and revocation of public/provider API roles. The backend enforces customer ownership; a private backend RLS policy alone does not establish end-user authorization.

Add forward migrations, preserve applied checksums and update the release schema manifest. Review old/new application compatibility, locking/backfill duration, backup requirements and rollback before applying. Do not auto-initialize an unknown schema or run migrations implicitly on app startup.

The shared runtime retains read-only catalogue access. Admin migration 011 provides a fixed-search-path security-definer function limited to atomic draft creation from an owned complete source. Review every privileged function's arguments, grants and invariants; never turn it into arbitrary SQL execution or general catalogue mutation.

## Retention and recovery

Document retention for authentication challenges/sessions, rate limits, audit events, uploads, customer information and accounting records. Cleanup is bounded, observable and retry-safe. Do not delete data whose retention or financial requirements are unresolved.

Back up the database, all relevant private/public object assets and required encryption-key material as a coordinated recovery set. Prove restoration into an isolated environment, including template references, purchased snapshots, source hashes and job state. Record actual recovery point/time and reconcile in-flight provider side effects before resuming workers.
