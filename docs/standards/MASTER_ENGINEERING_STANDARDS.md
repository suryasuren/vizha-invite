# Vizha Invites engineering standards

Updated 25 December 2026. Applies to this repository.

## Scope and authority

The Master Engineering Directive adopted on 6 December 2026 applies to the whole Vizha Invites application, including existing workflows and new modules. Developers and coding agents must read this index and the relevant standards before implementation.

Follow [AGENTS.md](../../AGENTS.md), product conventions and the explicit task scope. Preserve assigned product codes and historical purchases. Digital e-invitations use `VI-01-NNNN` across all categories. Leave unassigned product types unnumbered until the owner defines their mapping.

## Where to start

- **Every change.** Check the [product architecture](../PRODUCT_ARCHITECTURE.md) and [current gaps](../EXISTING_PRODUCT_ANALYSIS.md). Use the installed Next.js guides specified in AGENTS.md before writing code. Apply the [QA checks](TESTING_AND_QA_STANDARDS.md) appropriate to the affected workflow.
- **Public website.** Read the [frontend architecture](../frontend.md), [frontend engineering rules](FRONTEND_ENGINEERING_STANDARDS.md), [frontend system design](FRONTEND-SYSTEM-DESIGN.md) and [public website standards](PUBLIC-WEBSITE-STANDARDS.md). All four apply to public website changes. Apply responsive, accessibility, SEO, privacy, performance and recovery checks to the affected journey.
- **Admin and publication.** Use the [admin guide](../admin.md) for capabilities and [publication guide](../INVITATION-PUBLICATION.md) for PSDs. Check server authorisation and source privacy for each action.
- **Video templates.** Start with the [v1 contract](video-template-v1/README.md), [Premiere checklist](video-template-v1/AUTHORING.md) and [Jasmine Walk example](video-template-v1/jasmine-walk/README.md). These describe authoring requirements. Website import and rendering are pending.
- **Operations.** Use the [deployment guide](../PRODUCTION_DEPLOYMENT.md) and [request logging guide](../production-engineering/request-observability.md). Dated audits record observations at the time. Check the target environment before treating a feature as active.

## Applying overlapping standards

Keep approved CSS classes, DOM hierarchy, layout, typography, colours and styling unchanged under the visual rule in AGENTS.md. Limit layout-shift fixes to necessary changes. Match loading and transition geometry to the component being replaced. General design recommendations alone do not authorise restyling.

Optimistic interactions may give immediate, reversible feedback. Confirm saves, cart changes and payment outcomes only after the server accepts them. Preserve the last confirmed state through failures and reconcile uncertain outcomes before retrying.

Use the relevant workflow standard for detailed implementation and acceptance checks. The [release evidence](../EXISTING_PRODUCT_ANALYSIS.md#evidence-already-recorded) records a specific verification scope. Keep local checks, hosted Staging evidence and Production approval separate.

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

| Document                                                          | Responsibility                             |
| ----------------------------------------------------------------- | ------------------------------------------ |
| [Video template specification](video-template-v1/README.md)       | Authoring, editable fields and validation  |
| [Product architecture](../PRODUCT_ARCHITECTURE.md)                | Runtime boundaries and data flow           |
| [Existing product analysis](../EXISTING_PRODUCT_ANALYSIS.md)      | Inspected implementation and gaps          |
| [Frontend standards](FRONTEND_ENGINEERING_STANDARDS.md)           | UI state, requests and component ownership |
| [Backend standards](BACKEND_ENGINEERING_STANDARDS.md)             | Authorization, validation and services     |
| [Database standards](DATABASE_ENGINEERING_STANDARDS.md)           | Schema, privileges and migrations          |
| [Payments and transactions](PAYMENT_AND_TRANSACTION_STANDARDS.md) | Financial invariants and recovery          |
| [Performance](PERFORMANCE_AND_OPTIMIZATION.md)                    | Budgets and measurement                    |
| [Responsive design](RESPONSIVE_DESIGN_STANDARDS.md)               | Layout and input coverage                  |
| [Security and reliability](SECURITY_AND_RELIABILITY.md)           | Trust boundaries and operational failure   |
| [Testing and QA](TESTING_AND_QA_STANDARDS.md)                     | Verification commands and release evidence |
| [Production deployment](../PRODUCTION_DEPLOYMENT.md)              | Configuration, rollout and rollback        |
| [Architecture decisions](../ARCHITECTURE_DECISIONS.md)            | Decisions and tradeoffs                    |

## Structure

Keep route entry points in `src/app`, shared UI in `src/components`, features in `src/features` and browser helpers in `src/lib`. Backend modules live in `src/server`, `src/app/api` and `scripts`. Review the [architecture map](../architecture-map.html) before adding infrastructure.

Use the [API contract](../api/README.md), [backend setup guide](../backend/implementation-plan.md) and [dependency review](../production-engineering/dependency-review.md) for their respective workflows. Preserve historical evidence.
