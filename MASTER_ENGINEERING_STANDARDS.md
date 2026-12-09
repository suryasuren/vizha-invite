# Vizha Invites engineering standards

Updated 6 December 2026. Applies to the application in `vizha-premium/`.

## Scope and authority

These standards govern the **entire Vizha Invites application**, including the public storefront and information pages, catalogue, quick personalization, Studio editor, authentication, account, cart, checkout, payments, transaction recovery, notifications, delivery, downloads, customer uploads, admin, APIs, database, infrastructure and operational tooling. They apply to existing functionality, fixes and future modules. Admin is one feature area within this scope.

The supplied Master Engineering Directive is the application-wide implementation requirement, explicitly requested on 6 December 2026. Every developer and AI agent must read this document before implementation. These requirements do not certify that every release gate has passed. Module-specific operating instructions and measured evidence belong with the relevant module or runbook. The [current implementation and acceptance record](docs/production-engineering/application-audit-2026-12-06.md) distinguishes completed work from remaining release requirements.

Repository `AGENTS.md`, existing product conventions and explicit task scope remain authoritative. Preserve the established `VI-TT-NNNN` convention: digital invitations use `VI-01-NNNN`, regardless of category. Never allocate product identifiers in the browser or rewrite purchased snapshots.

## Required practices

- Understand the affected request, data and rendering path before editing it. Preserve existing public UI and test the changed boundary.
- Validate all mutations on the server; enforce identity, authorization and origin independently. Keep secrets and editable source files private.
- Use integer paise for money. Payment and order status must come from verified server facts.
- Use forward-only migrations, atomic financial transitions and explicit retry/idempotency semantics. Do not treat timeouts as confirmed failures.
- Provide loading, empty, error, partial-data, retry and success states across every data-dependent surface. Never use rotating spinners or generic activity indicators anywhere in the application. Content skeletons must reuse the loaded surface's structure, spacing, aspect ratios and responsive breakpoints; a generic list is not a substitute for a grid, table, cart or order. Use measured progress for uploads, rendering and downloads. Respect reduced motion, retain existing content during refresh where possible, and end loading on failure.
- Use bounded requests, queries, pools, file sizes and background jobs. Do not add infrastructure without an evidenced need.
- Record actual commands, results, environment and remaining limitations. Targets are not measured results.
- Deploy only a reviewed, reproducible artifact with its required schema, configuration, rollback and recovery procedure.

## Application-wide execution and release rules

1. Map the affected user journey, UI, API, persistence, provider and background-job dependencies. Inspect implementation before proposing changes.
2. Record baseline behavior and evidence appropriate to the change. Preserve the existing UI and product identity; a documentation update does not authorize a redesign.
3. Describe the proposed change, data migration, risks, acceptance checks and recovery path. Resolve scope from the user request; work within existing authorization.
4. Implement bounded changes with explicit ownership and failure handling. Keep permanent standards current when an architectural decision changes.
5. Verify the relevant unit, database, browser, security, accessibility, visual and performance checks. Record actual results, not only available test commands.
6. Before release, establish artifact/configuration/schema identity, backups, rollback, monitoring and operational ownership. Resolve failed required gates or document an explicitly accepted exception.

Maintain a debt register in the existing production-engineering tracker: affected area, evidence, severity, user impact, owner, next action and acceptance criteria. Distinguish implemented, locally verified, Staging verified and Production verified work. Do not infer one level from another. Reassess dependency/security/license exposure when dependency inputs change.

## Documentation map

| Document                                                               | Responsibility                             |
| ---------------------------------------------------------------------- | ------------------------------------------ |
| [Product architecture](docs/PRODUCT_ARCHITECTURE.md)                   | Runtime boundaries and data flow           |
| [Existing product analysis](docs/EXISTING_PRODUCT_ANALYSIS.md)         | Inspected implementation and gaps          |
| [Frontend standards](docs/FRONTEND_ENGINEERING_STANDARDS.md)           | UI state, requests and component ownership |
| [Backend standards](docs/BACKEND_ENGINEERING_STANDARDS.md)             | Authorization, validation and services     |
| [Database standards](docs/DATABASE_ENGINEERING_STANDARDS.md)           | Schema, privileges and migrations          |
| [Payments and transactions](docs/PAYMENT_AND_TRANSACTION_STANDARDS.md) | Financial invariants and recovery          |
| [Performance](docs/PERFORMANCE_AND_OPTIMIZATION.md)                    | Budgets and measurement                    |
| [Responsive design](docs/RESPONSIVE_DESIGN_STANDARDS.md)               | Layout and input coverage                  |
| [Security and reliability](docs/SECURITY_AND_RELIABILITY.md)           | Trust boundaries and operational failure   |
| [Testing and QA](docs/TESTING_AND_QA_STANDARDS.md)                     | Verification commands and release evidence |
| [Production deployment](docs/PRODUCTION_DEPLOYMENT.md)                 | Configuration, rollout and rollback        |
| [Architecture decisions](docs/ARCHITECTURE_DECISIONS.md)               | Decisions and tradeoffs                    |

## Structure

The existing Next.js application already separates `src/features`, `src/server` and route entry points. The requested top-level `frontend/`, `backend/` and `admin/` directories contain navigation and operating guides. Runtime code stays in its established directories; these guides describe the application-wide frontend/backend boundaries and the admin module. They are not duplicate applications or separately deployed services. See the architecture map before adding code.

Existing detailed references remain in `docs/frontend.md`, `docs/backend/`, `docs/api/` and `docs/production-engineering/`. Do not replace historical evidence with new unverified claims.
