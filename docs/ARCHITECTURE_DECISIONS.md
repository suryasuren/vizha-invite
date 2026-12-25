# Architecture decisions

Scope: the entire application. Entries record existing decisions and their tradeoffs; they do not prove a complete audit or hosted activation. Existing IDs are retained. New decisions must include date, context, choice, alternatives/tradeoffs, affected modules and verification/migration consequences.

## ADR 001 — One modular Next.js application

Recorded 4 December 2026. Keep the storefront, editor, account/cart and admin within the existing Next.js runtime. Route composition, feature UI, reusable browser services and server modules remain separated. Worker/operator execution has its own operational responsibilities. The [frontend](frontend.md), [backend](backend/implementation-plan.md) and [admin](admin.md) guides cover the same application.

This reuses identity, contracts, observability and deployment infrastructure. Shared changes can affect multiple journeys, so cross-feature regression checks remain necessary. Split deployables only when ownership/scaling requirements justify their added operational cost.

## ADR 002 — Verified sessions and explicit admin membership

The initial admin module shared the storefront’s verified Better Auth email session and relied on configured owners. Client profile data cannot grant a role.

**25 December 2026 update.** Migration `019_admin_roles.sql` adds owner-managed grants and an audit log. Configured owners retain exclusive control of membership. A saved grant allows reading and selected upload, review or publish actions while an owner remains configured. Checking capabilities on each request adds a lookup for members and lets a revocation take effect during an existing session. See [Role Management](admin.md#role-management).

## ADR 003 — Source PSDs and published editor documents are distinct

Admin completion creates a private draft product and variant. A PSD is not an executable Studio document or a customer-ready listing. Controlled publication provides reviewed covers, rendering assets and compatible revisions. This adds a preparation step but avoids selling designs that cannot be personalized/rendered correctly.

## ADR 004 — Media bytes outside relational records

Keep metadata, ownership, lifecycle and integrity manifests in PostgreSQL; keep public artwork and private photo/archive/source bytes in purpose-specific storage. Admin uses bounded retry-safe chunks and a local fallback only for loopback Staging. Hosting requires private object storage. This preserves database capacity but requires coordinated object/database/key recovery and old-reference compatibility.

## ADR 005 — Narrow privileged draft finalization and publication

Preserve the runtime role's read-only catalogue privileges. A fixed-search-path database function permits only an owned, complete source upload to atomically create a draft product, category link and default variant. Product-code allocation serializes against concurrent inserts. Low-frequency admin creation accepts that lock tradeoff; measure contention before expanding the workflow. Migration 013 adds a separate fixed-search-path publication function: a reviewed prepared revision becomes an active product atomically while retaining the draft’s category, price and business code.

## ADR 006 — Preserve visual identity and record honest evidence

Keep the existing public UI and interaction language unless a task requests redesign. New modules use the established brand and shared accessibility/lifecycle principles. Requirements and numerical targets are separate from measured results. The admin visual choice and its local checks remain documented in the module's review rather than defining the whole product's visual architecture.

## ADR 007 — Server authority and distinct draft state

Recorded 4 December 2026 from existing implementation. PostgreSQL/API state governs identity, committed carts, catalogue prices, orders and history. Standalone projects/preferences and temporary editor work retain their existing browser-local/in-memory roles. Version checks prevent stale cart writes. The tradeoff is explicit save/recovery handling under network failure; local state cannot masquerade as a committed purchase.

## ADR 008 — Immutable revisions and purchased snapshots

Catalogue rendering revisions and purchased order content are preserved independently of mutable product presentation. A newly published design must not change an old purchased invitation or invalidate saved references. Storage/versioning complexity is accepted to preserve rendering and financial history; cleanup needs retention/compatibility evidence.

## ADR 009 — Verified finance and durable leased jobs

Financial status comes from verified provider facts, not browser callbacks. Database records and encrypted provider recovery state support reconciliation. Webhook and delivery work use durable identity, leases and bounded retries. A send/charge timeout can remain uncertain rather than being replayed. This adds recovery work but prevents duplicate side effects. Live-mode acceptance is separate from existing test integration.

## ADR 010 — Shared contracts and bounded transport

Server schemas and operation definitions generate OpenAPI and browser validation. Shared HTTP services enforce bounded bodies, deadlines and explicit retry policy. Admin validators load separately to avoid public startup cost. Generated artifacts require synchronization; additive compatibility and failure responses need tests alongside successful DTOs.

## ADR 011 — Environment isolation and evidence-based release

Staging and Production use separate identities, credentials, data and storage. Migrations verify the target and checksums; destructive tests use uniquely owned disposable local databases. Reproducible builds, scoped CI gates, coordinated backup/restore and retained artifacts support release safety. Configuration/workflow files are not evidence that an environment or operational control is active.

## ADR 012 — Reuse loaded geometry during asynchronous work

Recorded 6 December 2026. Loading-only content reuses the existing feature card/grid/table classes and shared reduced-motion shimmer. The cart retains one actual layout, with inert controls until data resolves. Navigation retains the outgoing screen and gives feedback on the actual selected link. This avoids duplicate layouts, covered navigation and responsive drift. Unknown result counts and variable invitation content cannot be predicted exactly; measure transitions and keep empty/error states independent. Media placeholders have finite lifetime and dispose with their owning surface.

## ADR 013 — Manual review before financial reversals

Confirmed by the owner on 6 December 2026. Every refund/cancellation requires manual review through the existing support contact path. No request or review decision is proof of a provider refund. The application currently verifies provider outcomes but has no automatic refund/cancellation initiation endpoint. Retain that boundary. A durable reviewer/decision/provider-reference audit trail and operational acceptance are required before enabling live reversal processing; do not introduce automatic money movement or invent eligibility/partial-refund rules.

## ADR 014 — Reduce repeated work without stale authorization

Recorded 6 December 2026 after the second implementation review. Coalesce only in-flight database identity checks for the same pool and expected identity, discarding both success and failure on completion. Keep all session, profile, ownership and rate-limit checks authoritative per request. This reduces concurrent pool work without introducing a timed cache or another service. Saved cart documents remain the preview authority; catalogue metadata still supplies current availability and amounts, while full catalogue documents are included only for unresolved legacy previews.

## ADR 015 — Optimize existing delivery and release startup resources

Recorded 6 December 2026. Use the already-installed Next CSS minifier for custom route bundles, retaining source order, content addressing and visual parity checks. No replacement design system, font or image artwork is introduced. Remove resource hints only when measurements justify it; the font-preload removal experiment was reverted after showing no meaningful LCP improvement. Initial-paint timeout cleanup cancels its observers/listeners rather than merely resolving the caller.

## ADR 016 — Public listings survive brief database failures; failures are locatable

Recorded 13 December 2026. The home and catalogue pages ran the database identity check on every render, before consulting the in-memory public catalogue, so a short database outage or exhausted pool replaced the homepage with the error page even with a good listing cached. The identity check now runs inside the cache refresh, before every database read, so the environment guarantee is unchanged. A failed refresh serves the last good listing for up to 24 hours and reports the failure; a cold start or an older listing still fails visibly. This is acceptable because the listing is presentation only: cart writes and checkout re-read availability and authoritative prices. ADR 014's per-request session, profile, ownership and rate-limit checks are unaffected. Alternatives considered: a timed identity cache for all requests (rejected: broader than the problem) and a static catalogue fallback (deferred: needs a build-time snapshot and invalidation design). Unexpected failures previously logged only a classification; `request.failure` now adds class, allow-listed code and message-free stack frames (see request observability). Verified with unit tests for identity ordering, outage fallback, background-refresh reporting and redaction, a production build, and local preview renders of `/` and `/e-invitations/`. Visible UI is unchanged.

## ADR 017 — Trust only `CF-Connecting-IP` for client addresses on Render

Recorded 13 December 2026. Without `TRUSTED_CLIENT_IP_HEADER`, every hosted request was attributed to `unknown`, so all anonymous visitors shared one rate-limit bucket. A temporary Staging-only probe (since removed) logged header classifications and salted fingerprints, never addresses, while requests carried spoofed values from 203.0.113.0/24. Findings on staging.vizhainvites.com and the onrender.com address: Render is fronted by Cloudflare; a client-supplied `CF-Connecting-IP` is rejected with 403 before reaching the application; the delivered `CF-Connecting-IP` matched the client entry Cloudflare added to `X-Forwarded-For`; `X-Forwarded-For`, `X-Client-IP` and `Forwarded` retained spoofed entries and must never be trusted; `X-Real-IP` was removed; a spoofed `True-Client-IP` was overwritten. Render's internal health checks carry no Cloudflare header and remain `unknown`, which is harmless because health is not rate limited. Choice: `TRUSTED_CLIENT_IP_HEADER=cf-connecting-ip` for Staging. This depends on Render's edge behaviour, which Render does not document; re-verify after platform changes and on the Production domain before launch.

## ADR 018 — Reconciled re-attempts for a failed Orders POST

Recorded 13 December 2026; refines ADR 009. A checkout's claim is stored before the Orders POST, and every provider failure (timeout or definite rejection) surfaced identically. A retry then found no order for the receipt and returned "pending — contact support" for that exact cart indefinitely; only the operator recovery script could resolve it. A retry now recovers by receipt as before; when Razorpay reports no order for the receipt and the latest attempt is at least two minutes old, the retry may create the order again after winning a create-only `attempt-<fingerprint>-<n>` record, with at most three creation attempts per fingerprint. An ambiguous receipt (more than one order) never creates. This is reconciliation, not a blind replay: an accepted-but-unanswered POST is found by receipt and reused. Residual risk: if the provider's receipt listing lagged by more than two minutes, a second unpaid order could exist; creating an order moves no money, the customer can pay only the persisted order, and the orphan is visible by receipt. Alternative considered: classifying definite 4xx rejections for immediate release (rejected for now: the existing client maps all failures to one error and misclassification would risk duplicates). Verified with unit tests for delayed re-attempt, concurrent retries (one POST), recovery of an accepted order, the attempt bound and ambiguous receipts; the 20 existing payment tests pass unchanged.

## ADR 019 — Fewer sequential database round trips for signed-in requests

Recorded 14 December 2026; refines ADR 014 without weakening it. The hosted database is about 79 ms from the application per query, and every signed-in request ran five queries one after another (identity, session, user, profile, rate limit). Three changes remove waits without caching anything: Better Auth loads the session and its user in one joined query (`advanced.database.joins`); the read-only session lookup runs alongside the identity check, and a response is still produced only after both succeed (a refreshing lookup that may write still waits for the identity check first); and the cart read, orders list and invoice download take their per-user rate limit alongside the profile read, with the request still refused when either fails. Write routes keep their order, because the same-origin check must run before a request can spend the user's quota. Session, profile, ownership and rate-limit checks remain authoritative per request. Measured on a local database with 79 ms added per query: cart read 585 → 330 ms, orders 495 → 252 ms, session 324 → 248 ms, add to cart 1329 → 1168 ms. Verified with lint, typecheck, unit and backend suites and a production build. Visible UI is unchanged.

Follow-up, same day: a single cart item write now creates and locks the cart in one upsert (`ON CONFLICT DO UPDATE` takes the same row lock `FOR UPDATE` did), reads the existing item and the item count in one query, and saves the item and bumps the cart revision in one statement. The product availability check stays inside the transaction rather than running in parallel, to avoid holding two pool connections per write. Add to cart: 15 → 12 queries, 1168 → 925 ms at 79 ms per query. A backend test covers racing first writes to a new cart, revision bumps, the five-item limit and removing a missing item; it passes against both the old and new code.

## ADR 020 — Real-visitor page speed goes to the server log

Recorded 14 December 2026. The browser already measured Core Web Vitals but sent nothing, because no reporting address was configured, and lab Lighthouse runs could not show how fast the site is for real phones on Render. The root layout now names `/api/vitals/`, a same-origin endpoint that validates a strict schema and writes one anonymous `web_vitals` log line per reading (see request observability). It reduces pages to known routes and keeps no account, address or query string. Abuse control is an in-memory per-client and per-instance limit instead of the database rate limit: a reading is not worth a database round trip, and the base request wrapper is used so readings add no operations-storage writes. Alternatives considered: a third-party analytics service (rejected: privacy policy and an extra vendor) and storing readings in Postgres (deferred until log volume or retention proves insufficient). Lab result at the time (local, HTTP/2, simulated slow 4G): every budget passed except mobile LCP on `/` (2.73 s) and `/e-invitations/` (2.51 s), whose image is already small, AVIF, preloaded and high priority; changes that would alter the image or layout were not made. Verified with unit tests, a local browser run logging phone and desktop readings, and rejection checks (other origin 403, extra field 400, non-JSON 415, flood 429). Visible UI is unchanged.

## Historical commit notes

These five Staging commits share the title `updated`. Use the file summaries below for audits and rollback planning. Reverting application code leaves migrations 015 and 016 applied. Follow the [rollback procedure](PRODUCTION_DEPLOYMENT.md#rollback-and-recovery) and preserve shared Git history.

| Commit    | Date        | What changed                                                                                                                                                                                                                                                        |
| --------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `f20eb0e` | 12 Dec 2026 | Personalization included the invitation dialog, quick editor, imported templates and template dates, storefront styles and the loading screen, related browser tests.                                                                                               |
| `9946ba1` | 12 Dec 2026 | Catalogue tabs and gallery layout (`CatalogueView`, `catalogue-tabs`, page surface).                                                                                                                                                                                |
| `ff4f157` | 12 Dec 2026 | Site header, menu, announcement bar and site-language switcher, home page and storefront styles.                                                                                                                                                                    |
| `6221e98` | 13 Dec 2026 | Admin template translations included the translation API routes, background translation jobs, AI translation, review screens, template language handling in the editor and catalogue, test-database tooling. **Migration `015_template_languages.sql`.**            |
| `e248989` | 13 Dec 2026 | Admin template lifecycle (listing route, archive confirmation, template cards and row menu), public catalogue outage fallback and failure diagnostics (ADR 016), temporary client-address probe (removed in `c2bdc09`). **Migration `016_template_lifecycle.sql`.** |
