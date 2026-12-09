# Application engineering implementation — 6 December 2026

Scope: the complete `vizha-premium` application. The parent workspace's design exports and third-party research repositories are not runtime code. The user's directive explicitly requires implementation while preserving the existing UI. Pre-existing uncommitted changes, including the 4 December audit fixes, are retained.

## Discovery and blueprint

The inspected architecture remains the modular Next.js 16.4.6 / React 19.3.1 application described in [Product architecture](../PRODUCT_ARCHITECTURE.md). TypeScript 6.0.3 and existing JavaScript controllers share server-generated contracts. PostgreSQL with 13 forward migrations owns identity, carts, catalogue, orders, financial snapshots, uploads and job leases. Better Auth provides email OTP and database sessions. Razorpay is test-only. Private storage, public catalogue delivery, rendering and Resend delivery have separate boundaries. npm and the existing lockfile remain authoritative.

Discovery covered the route/component/feature/service inventory, frontend lifecycle and stylesheet ownership, data and image loading, authentication and authorization, rate limits, database pool/identity/transactions, catalogue query and pagination paths, payment reconciliation and webhook verification, immutable purchase facts, delivery eligibility/leases, source and customer storage boundaries, observability, CI and existing verification tools. Existing detailed schema, API, operations and architecture documents remain authoritative; this is not a claim of exhaustive line-by-line or external operational verification.

Retain the framework, database, server authority, authenticated ownership, financial state machine, durable jobs and approved UI. Do not add a second application, a new queue service, new financial policy or a design system. Correct reproduced defects and add regression evidence at their actual boundaries.

| Priority | Finding / implementation | Acceptance |
| --- | --- | --- |
| High | Previously measured mobile LCP exceeds 2.5 seconds | Fresh production-build baseline, critical-path inspection, controlled measurement of any optimization; retain all thresholds |
| High | Sustained 1,000-user capacity remains unestablished | Measure target workload with normal authorization/rate limits; separately record hosted sustained/spike/soak requirements |
| Medium | Deferred-image shimmer transforms the image element itself | Shimmer moves within reserved image geometry; reduced motion is static; no overflow or transformed hit targets |
| Medium | Account orders/saved designs and Studio artwork reuse an unrelated list skeleton | Reuse actual card/grid structure and responsive rules, with accessible status and independent failure handling |
| Medium | Navigation uses a generic full-screen page placeholder | Preserve navigation and loaded content during transition; verify slow/cancelled/failed route transitions without a misleading screen |
| High | Live providers, refund/cancellation initiation, hosted restore/alerts and release acceptance need external configuration and business facts | Do not activate money movement or invent policy; retain explicit release blockers and environment-specific runbooks |

## Verification record

Generated logs and browser evidence: `performance-results/engineering-2026-12-06/`. Local environment: macOS, Node 26.7.0, installed Chrome/Firefox/WebKit; CI uses Node 22. Disposable fixture databases and provider mocks are separate from hosted Staging and Production.

- Baseline: 261 unit tests passed; 87 isolated PostgreSQL integration tests passed; TypeScript passed.
- The first backend/browser attempt found the existing local PostgreSQL instance stopped. It was started without replacing credentials or modifying hosted data, then tests were rerun. Two sandbox-only mock-server failures were resolved by running the existing unit suite with local networking permission.
- Final unit suite: **267 passed**. Isolated admin backend suite: **6 passed**. Admin browser suite: **20 view/accessibility checks passed**, including delayed loading at 390/768/1440px.
- Full production-build quality run: **29 of 31 suites passed**. Passing coverage includes HTTP/contracts, uploads, network recovery/deadlines, downloads, security, navigation, account, Studio startup/restoration, initialization failures, checkout/payment recovery, personalization, session changes, delivery workers, CSP, motion, responsive layouts, loading and deferred artwork. **Lighthouse and 1,000-user capacity failed**; their thresholds remain unchanged. See `full-suites.json` and `final-quality.log`.
- Responsive matrix: **132 cases passed** across Chrome, Firefox and WebKit. New delayed-loading/failure checks passed at seven browser/viewport combinations. A subsequent fresh production build reran `loading-states account` successfully after the last saved-price/skeleton-color changes (`focused-quality.log`).
- After the owner supplied support contacts, a further fresh production build passed all **132 responsive cases** again (`contact-responsive.log`). Direct browser checks verified email/WhatsApp link destinations, manual-review wording and no horizontal overflow on the three policy pages at 320px (`support-links.json`). These checks did not send customer messages. Final contact changes also passed TypeScript, ESLint and Prettier.
- TypeScript, ESLint, Prettier, schema/API/browser-contract checks and 60 Studio domain checks passed. Security scanning passed for 404 source files and seven positive fixtures. The final npm registry audit reported zero vulnerabilities. These checks do not replace penetration testing or production configuration review.

### Measured performance gates

Lighthouse 13.6.0, local production build, HTTP/1.1, fresh Chrome runs with the harness's default mobile simulation and configured desktop profile; one final sample per route/profile. Staging stays intentionally unindexed. Accessibility, best-practices and applicable technical SEO gates passed. LCP and mobile performance gates did not all pass.

| Route | Mobile LCP / score | Desktop LCP / score |
| --- | --- | --- |
| Home | 3,296 ms / 93 | 1,029 ms / 99 |
| Catalogue | 3,840 ms / 89 | 725 ms / 100 |
| Studio | 3,685 ms / 89 | 790 ms / 100 |

All six samples met CLS ≤ 0.1 and TBT ≤ 200 ms; TBT is not field INP. Detailed reports: `performance-results/engineering-2026-12-06-final/lighthouse/`. Main images were eager/discoverable; render-blocking route CSS and concurrent font delivery remain measured startup costs. Resolve these without changing the approved typography/layout and validate repeated cold/warm samples on the actual hosted transport.

The target capacity profile used **1,000 authenticated synthetic users**, a 60-second workload (65 seconds including completion), ordinary rate limits, a three-connection application pool and one monitoring connection. It completed **17,265 requests: 16,530 HTTP 200 and 735 HTTP 429**, with **zero HTTP 5xx or transport errors**. Successful read p95/p99 was **412/1,003 ms**; write p95/p99 was **723/1,108 ms**. Sampled application RSS peaked at approximately **399 MiB**, with four observed database connections including monitoring. The run **failed** both latency and zero-unexpected-response acceptance. Shared-loopback catalogue throttling explains the 429s but does not excuse the latency failure. Evidence: `capacity-target.json`. Distributed hosted sustained/spike/soak and real-provider workloads are still required; this short local run cannot prove production capacity or availability.

## Implemented changes

- Replaced generic account and artwork list placeholders with their existing loaded card/grid geometry. The cart now uses its actual layout and order-summary component during loading, with controls inert until its request settles. Admin placeholders include the real cover/name/metadata columns and responsive row classes.
- Removed the generic page-wide navigation overlay. The outgoing page and navigation remain usable, the selected link shimmers in place, and the pending state is cleared on completion/disposal or a bounded deadline. Page initialization failure stops its loading-only surfaces and retains retry feedback.
- Deferred-image shimmer no longer transforms the entire image. Loading decoration persists until the actual image load/error, then clears; deadlines, removed DOM nodes and route disposal also release it. Existing decorative rotations are preserved.
- Account saved cards and empty-state illustrations now use existing responsive image delivery with explicit dimensions and lazy/async loading. The original `/assets/catalogue-lotus.png` measured **1,601,534 bytes**; its 384px AVIF variant measured **7,623 bytes** on the same local production server (99.5% fewer image-body bytes). That variant covers the existing 150 CSS-pixel illustration at up to 2× DPR. This is a resource-size measurement, not a claim of site-wide LCP improvement.
- Saved-design price labels preserve paise: ₹249.99 remains ₹249.99 instead of rounding to ₹250. Whole-rupee presentation remains ₹249. Checkout/server financial amounts are unchanged.
- Updated the existing development-only minimatch override to 11.0.10 after a fresh low-severity advisory. The follow-up registry audit has zero findings; the earlier lockfile fixes remain intact.
- Recorded the owner's manual-review requirement and corrected the existing cancellation-policy paragraph. No automatic refund/cancellation initiation was added; verified provider facts remain the financial authority.
- Replaced the refund, shipping and terms support placeholders with the owner's supplied email and WhatsApp links, also exposed in the existing footer contact area. `src/lib/support.ts` is the shared contact source. Legal-operator, privacy-officer and postal-address facts remain separate unconfirmed requirements; support details do not establish those roles.

The changes preserve loaded layouts, typography, artwork, spacing and established navigation. Loading feedback and the explicitly confirmed policy/price corrections are intentional changes. Screenshot inspection and geometric checks do not imply pixel-exact verification of every possible data state.

## Performance experiment

Tested discovering route CSS before font preloads with additional resource hints. The single paired baseline/candidate samples did **not** demonstrate an improvement: home mobile LCP 3,221 → 3,366 ms; catalogue 3,449 → 3,448 ms; Studio 3,233 → 3,983 ms. The experiment was removed. These noisy individual samples are not attributed as a causal regression or improvement; they are evidence not to retain an unproven optimization. No budget was relaxed. Final measurements use the original resource-hint behavior.

## Directive coverage and remaining acceptance

| Directive area | Implemented boundary / verification | Remaining acceptance |
| --- | --- | --- |
| Product understanding and permanent standards | Existing architecture, schemas, flows and all requested supporting standards retained; current blueprint and decisions updated | Continue maintaining module evidence as implementation evolves |
| Existing UI and interaction quality | Reused loaded component/CSS geometry; retained navigation; reduced-motion and failure-state tests | Full manual physical-device and assistive-technology matrix |
| Loading and media | Targeted account/cart/admin/artwork skeletons, bounded image lifecycle, responsive account artwork | Invitation-specific Studio preview/form geometry across every published template and all variable-result states |
| Frontend performance | Fresh production-build Lighthouse and resource-size measurements; failed speculative optimization removed | Required mobile LCP and stricter repository score budgets must pass; field p75 evidence remains absent |
| Backend, database and security | Existing bounded pools, identity/ownership, validation, transactions, constraints, pagination and rate limits; fresh 87-test backend baseline and security scans | Hosted configuration, sustained pressure, penetration and recovery acceptance |
| Payment/refund/cancellation | Verified provider state, duplicate/reordered-event tests and immutable snapshots retained; manual-review policy and actual support links supplied by owner | Complete live-mode implementation/activation and durable operator review/decision/provider-reference records before live reversal processing |
| Background workers | Existing durable delivery/webhook jobs, leases, retry/dead/uncertain handling retained and regression-tested | Real worker/scheduler activation, provider delivery and operational ownership |
| 1,000 concurrent users | Target-profile test retains normal authorization and rate limits | Successful distributed hosted sustained/spike/soak acceptance; a loopback test cannot establish hosted capacity |
| Observability and production release | Existing structured API logs, health/operations checks, deployment/rollback/runbooks and December milestones | Active production RUM endpoint, alert recipients, coordinated object/database/key restore and exact-artifact hosted CI |

Nothing in this record certifies equivalence to a named global product, 99.9% availability, live financial acceptance or complete production readiness. Do not mark these open gates complete using a build result or a test-only provider run.

## December release sequence

| Window (2026) | Required outcome | Responsibility |
| --- | --- | --- |
| 6–12 December | Reproduce critical findings, implement bounded corrections, retain unit/database/browser evidence | Application engineering |
| 13–19 December | Meet mobile budgets; validate hosted capacity and private storage/worker/provider boundaries; confirm refund/cancellation rules | Engineering, platform and business owner |
| 20–24 December | Exact-artifact CI, manual devices/assistive technology, coordinated isolated restore, alert and rollback rehearsal | QA and operations |
| 25–31 December | Controlled release only after critical gates pass; observe latency, financial/queue outcomes and errors | Release owner |

These dates are planning targets, not permission to waive a failed gate. Recovery uses the prior compatible application artifact, retained additive schema and coordinated database/object/key backups. No customer messages, live charges, hosted writes or deployments are part of this local verification run.

## Second implementation pass — reanalysis requested by the owner

Rechecked the current uncommitted implementation, prior failed performance/capacity reports, initial rendering/resource delivery, cart preview consumers, template immutability, authentication/runtime/database boundaries and startup resource cleanup. This pass retains the earlier changes and manual-review policy. Evidence lives in `performance-results/engineering-pass2/`, with separate baseline and optimized Lighthouse folders.

### Findings and changes

1. **Custom route CSS skipped minification.** The existing bundle generator now uses Next's installed CSS minifier with its color setting preserved, and development/build configuration waits for completion. Production-server configuration skips both compiler import and file generation, avoiding runtime compilation or source writes. No new package or stylesheet design was introduced. Content hashes address the resulting bytes. Compressed file sizes (gzip, same local settings) changed as follows:

   | Bundle | Before | After |
   | --- | ---: | ---: |
   | Home | 33,190 B | 28,863 B |
   | Catalogue | 31,670 B | 27,795 B |
   | Cart | 31,375 B | 27,416 B |
   | Information | 40,317 B | 35,681 B |
   | Studio | 27,943 B | 24,827 B |
   | Login | 11,096 B | 9,790 B |
   | Account | 4,297 B | 4,208 B |

   Home and catalogue screenshots matched exactly at 390px and 1440px. Initial Studio screenshots differed slightly during startup; after waiting for canvas images/fonts and checking repeated stylesheet swaps, both widths also matched exactly. Evidence: `css-bytes.json`, `css-visual-parity.json`, `css-studio-settled.json`. This is a checked visual sample, not exhaustive pixel equivalence for every screen.

2. **Cart reads duplicated complete template documents.** Saved invitation documents remain intact and authoritative. When all items have their own document, the response requests catalogue metadata without another full template document. Unresolved legacy previews retain full catalogue fallback. Empty carts skip the catalogue query. Database regression coverage verifies saved wording/layout, current price/availability, fallback behavior and a fixture payload reduction greater than 30%. No price, ownership, revision or checkout checks were removed.

3. **Concurrent requests repeated the same environment-identity query.** Checks now share only currently executing work for the exact same pool and expected role/environment/instance. Completion or rejection removes the shared entry immediately. Later calls verify again. Tests cover 100 concurrent callers, changed expected identities, separate pools, mismatches and recovery after database failure. Authentication, profile, rate-limit and financial state remain uncached.

4. **The initial-paint deadline left image listeners and PerformanceObservers alive.** The shared startup wait now cancels those resources on paint, error or the existing two-second deadline. Targeted tests cover stalled images, genuine LCP completion, cached non-LCP images and errors. Fonts, artwork, interactivity deadlines and the loaded design are unchanged.

### Experiments and acceptance

Removing font preloads produced no meaningful benefit in the paired local samples (home mobile LCP 3,375 → 3,371 ms; catalogue 3,444 → 3,446 ms; Studio 3,012 → 3,010 ms), so the original hints were restored. No threshold or workload was weakened.

The unit suite passes **271 tests**, and the isolated PostgreSQL suite passes **90 tests**. TypeScript, ESLint and formatting pass. Focused static/public security scans pass for 405 source files and seven positive fixtures. The optimized production-build run passes **10 of 12 suites**, including all 132 responsive cases, checkout/payment recovery, Studio startup/failure/resize, navigation, account, cart, contracts, regression and loading states. Lighthouse and capacity retain their failed status (`quality-suites.json`).

The new target-capacity run kept the same 1,000 users, 60-second workload, three-connection application pool and rate policies. It completed in 65 seconds with **17,311 requests**, **16,572 HTTP 200**, **739 HTTP 429**, **zero HTTP 5xx** and **zero transport errors**. Read p95/p99 was **293/785 ms**; write p95/p99 was **456/884 ms**, compared with **412/1,003 ms** and **723/1,108 ms** in the earlier run. Successful-response latency met the configured limits in this sample. Sampled RSS peaked at approximately **411 MiB**, with four observed connections including monitoring. This is a measured local improvement, not a statistically established hosted service level. **Overall capacity acceptance still fails** because of shared-IP catalogue throttling, and distributed hosted sustained/spike/soak acceptance is still outstanding. See `capacity-target.json`.

The first optimized Lighthouse sample recorded mobile LCP **3,217 ms / 3,519 ms / 3,680 ms** for home/catalogue/Studio and desktop LCP **1,030 ms / 815 ms / 789 ms**. A fresh build including the startup cleanup passed loading, navigation, initialization-failure, runtime security and CSP suites (five of six suites); Lighthouse remained failed. Its mobile LCP was **3,365 ms / 3,912 ms / 3,681 ms**, with desktop **1,030 ms / 705 ms / 791 ms**. Mobile remains above 2.5 seconds, and no consistent LCP gain is established. Both samples are retained; do not select only the faster result. See `final-source-suites.json` and `performance-results/engineering-pass2-final/lighthouse/`.

The production configuration was separately checked to return without importing the CSS compiler or changing the generated manifest. The subsequent fresh production build and HTTP suite passed. Its repeated 1,000-user run completed **17,315 requests** in 65 seconds: **16,575 HTTP 200**, **740 HTTP 429**, **zero HTTP 5xx** and **zero transport errors**. Read p95/p99 was **291/829 ms**; write p95/p99 was **377/922 ms**. Both optimized local runs met the successful-response latency limits. Sampled RSS peaked at approximately **346 MiB**, versus 411 MiB in the preceding run; four connections included monitoring. Overall capacity acceptance remains **FAIL** because of throttling. See `capacity-final.json`, `server-suites.json` and `server-verification.log`. Source hashes for the nine implementation/test files are retained in `source-hashes.json`; these are not a complete deployable-artifact manifest.

No release gate, rate limit, connection limit or financial safeguard was weakened. Mobile LCP, distributed hosted capacity, live financial/review operations, physical-device/assistive-technology coverage and hosted operations/recovery acceptance remain open. The application is not yet production-ready, and no deployment was performed.
