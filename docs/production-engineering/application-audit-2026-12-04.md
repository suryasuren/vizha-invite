# Application engineering audit — 4 December 2026

Scope: the application in `vizha-premium/`, including storefront, Studio, account, commerce, admin, services, migrations, workers, tooling and CI. The parent workspace also contains design source/output and third-party research repositories; those are not application runtime code and are not rewritten. Source baseline: `0c58461`, branch `next-upgrade`, plus the existing uncommitted work recorded in `performance-results/engineering-audit-2026-12-04/initial-status.txt`.

The user requested analysis, implementation and issue correction across the application. The supplied directive is the assessment reference. No live payments, customer messages, production deployment, destructive data operations or new infrastructure are implied by this local engineering work.

## Discovery and implementation plan

The current runtime and end-to-end journeys are mapped in [Product architecture](../PRODUCT_ARCHITECTURE.md). Next.js/React serve the application, existing JavaScript controllers own editor interactions, PostgreSQL owns sessions/commerce/catalogue, and generated contracts connect browser and server. Private sources, paid archives and customer photos have distinct storage purposes. Payments remain test-only; webhook and delivery jobs use durable database state. Local destructive fixtures use the existing uniquely owned disposable PostgreSQL harness.

Retain the architecture and current visual identity. Reuse existing standards and tests. Historical November audit findings are leads to reproduce, not current defect counts. The 534-file count includes tests, tooling and generated contracts; compliance is assessed against applicable boundaries and journeys, not by assigning every rule to every file.

| Order | Work | Risk and acceptance | Recovery |
| --- | --- | --- | --- |
| 1 | Capture current static, database, browser, responsive, security and performance results | Read-only application inspection; local disposable fixtures only | Stop owned test servers; harness removes its own database |
| 2 | Correct confirmed formatting failures | Low; configured formatting gate passes without semantic changes | Restore only this batch's formatting diff |
| 3 | Review and patch vulnerable tooling dependencies | Medium; compatible version ranges, license review, lockfile integrity, audit and regression checks | Restore pre-batch dependency inputs and reinstall the lockfile |
| 4 | Investigate static security and browser failures; fix reproducible causes | Per-finding risk assessment and focused regression before closure; no suppressing real failures | Revert only the relevant local patch; no schema changes planned |
| 5 | Validate responsive/loading/performance and compare changed UI-adjacent paths | Retain baseline results; investigate failures and record actual environment | Preserve existing UI and prior assets |
| 6 | Reconcile evidence and release gaps in the existing engineering records | Record verified, failed and unverified separately; no universal compliance or production-readiness claim | Documentation history retains earlier evidence |

## Baseline evidence

Evidence directory: `performance-results/engineering-audit-2026-12-04/` (ignored generated output). Test runtime is local macOS/Node 26.7.0; CI uses Node 22, so local success is not a claim of a fresh hosted CI run.

- Type checking, lint, 13-migration schema manifest and generated API/browser contracts passed in the preceding assessment of this same working tree.
- 252 unit tests passed across the initial run and the two loopback tests rerun with local server permissions.
- `format:check` failed in six files: checkout dialog CSS, Studio document model/export, shared loading skeleton, style bundle manifest, and performance audit script.
- Fresh isolated backend suite: 87 passed, zero failed.
- Fresh dependency registry audit initially flagged two transitive development dependencies (`cross-spawn` critical and `ws` high). Both were patched within the consumers' supported ranges; the subsequent audit reported zero findings.
- Static scanning initially flagged `url-data-in-html` at the Studio initial-preview markup boundary. Validation and escaping were traced and tested; see the reviewed exclusion below.
- The full baseline quality run executed 28 suites: 24 passed; recovery, deadline and motion tests had stale expectations/fixture isolation defects; Lighthouse failed mobile performance budgets. The first three were corrected and passed on rerun. Performance remains a release gap.

## Implemented corrections

| Area | Confirmed issue and correction | Evidence |
| --- | --- | --- |
| Studio preview | Disposing a route left image listeners and animation callbacks alive; the load deadline stopped protecting a background tab waiting for an animation frame. Cleanup now removes listeners and cancels callbacks, keeps the deadline active, and counts each image only once. | New preview lifecycle unit cases; production-build Studio startup, loading and navigation regressions |
| Account and artwork | Late catalogue responses or image decoding could update a disposed controller and show stale notifications. Continuations now check scope disposal before changing UI or editor state. | Five new delayed-success/failure/decode unit cases; account and editor browser suites |
| Dependency security | Patched `cross-spawn` 7.0.6 → 7.1.2 and `ws` 8.22.2 → 8.23.1; no direct dependency added. | Lockfile review, MIT metadata, zero-finding registry audit and refreshed inventory |
| Formatting/build stability | Six existing formatting failures corrected; the style bundle generator now preserves formatting when its parsed manifest is unchanged. | Formatting check and production builds |
| Browser reliability | Recovery/deadline selectors now match the current account empty state; motion tests use current tabs and always clear authentication cookies, including after failure. | All nine affected quality suites passed, including 48 motion cases across Chrome, Firefox and WebKit |
| Home-page image loading | Decorative occasion artwork now waits until its section approaches the viewport. Existing geometry and artwork are retained, with the original no-JavaScript fallback. | Initial mobile trace omits the 93,471-byte sprite request; scroll, geometry and fallback checks in three engines |
| CI coverage | Added the existing admin browser journey to backend CI and retained its artifacts. | Local command verification; a new hosted CI run is still required |
| Capacity evidence | Added an explicit 1,000-user bounded profile and p50/p99 reporting with p99 acceptance checks; retained existing authentication, resource limits and rate limiting. | Target workload results below; not a claim of sustained capacity |
| Acceptance records | 71 historical completion records no longer matched their source digests. Tracker, acceptance records and batch ledgers now mark them `REVALIDATION PENDING`, retaining prior evidence and hashes. | `production:status` is consistent: 3 matching completed records, 764 remaining/revalidation items out of 767; product release remains unapproved |

The Studio `innerHTML` scanner exclusion is one reviewed line, **not a fixed exploitable vulnerability**: draft and catalogue documents pass `model.validate`, and `model.markup` escapes attribute/text values and restricts geometry/font output. A hostile-attribute unit regression supplements existing domain and browser injection tests. The scanner rule and its seven positive fixtures remain enabled. This boundary must be re-reviewed if validation or markup generation changes.

## Final local validation

| Check | Result and boundary |
| --- | --- |
| Production build, type checking, lint, formatting | PASS; generated route-type path restored to the pre-task development setting after the build |
| Unit tests | 261 PASS, zero failures/skips; nine new lifecycle/markup cases |
| Studio domain tests | 60 PASS |
| Isolated PostgreSQL backend / admin tests | 87 / 6 PASS; local disposable databases |
| Schema / API / browser contracts | 13 migration checks; 35 API operations, 37 schemas; 26 storefront and 9 admin browser operations verified |
| Baseline application-wide quality | 24/28 suites initially passed; the three failing functional suites passed after fixes; Lighthouse remains failed |
| Affected browser regression rerun | 9/9 suites PASS: recovery, deadlines, motion, Studio startup, account, security, route audit, regression and loading |
| Final route/accessibility audit | 24/24 desktop/mobile route cases PASS |
| Responsive baseline | 132/132 cases PASS; not a substitute for manual physical-device testing |
| Final decorative artwork checks | 9/9 PASS: two widths plus no-JavaScript fallback in Chrome, Firefox and WebKit. Firefox's 0.000122 CSS-pixel rounding after scroll uses a tolerance below 0.01 pixel; visible geometry changes still fail. |
| Final admin browser journey | PASS: authentication, retryable private upload/download, review/publication and catalogue visibility; 17 responsive/accessibility view checks |
| Static and public security checks | PASS: 404 source files, all seven positive rule fixtures; focused scan with the reviewed exclusion described above |
| Dependency audit | Zero registry findings after the two compatible patches; refreshed CycloneDX inventory retained |
| Performance / target capacity | FAIL; measurements below, unchanged release thresholds |
| Production evidence ledger | CONSISTENT after stale completion claims were marked for revalidation; no source hashes refreshed to manufacture acceptance |

The final inventory records SHA-256 values for 538 code files (the original 534 plus four regression-test files). Inventory coverage is not a claim that every file has exhaustive manual review or test coverage. Final logs and snapshots are under `performance-results/engineering-audit-2026-12-04/`; repeated Lighthouse inputs/results are in `performance-results/engineering-perf-control/` and `performance-results/engineering-perf-candidate/`. These generated artifacts are ignored locally; CI retains evidence when the exact revision is tested. No hosted CI or deployment was initiated by this audit.

## Performance and visual evidence

Lighthouse used Chrome, a production build, local HTTP/1.1 and simulated mobile throttling (150 ms RTT, 1,638.4 Kbit/s, 4× CPU slowdown). Three samples per variant were retained. The control restored only the three decorative-loading source files; dependencies and other corrections were the same. These are laboratory medians, not field p75 results.

| Route | Mobile LCP control → candidate | Mobile performance score control → candidate | Candidate desktop LCP / score |
| --- | --- | --- | --- |
| Home | 3,374 → 3,369 ms | 92 → 92 | 1,028 ms / 99 |
| E-invitations | 3,690 → 3,524 ms | 90 → 91 | 726 ms / 100 |
| Studio | 3,832 → 3,985 ms | 88 → 87 | 791 ms / 100 |

The decorative-loading change removes an unnecessary early request but shows **no meaningful home LCP improvement**. The other routes were unchanged by that experiment; their variation is not attributed to this patch. Mobile LCP remains above 2,500 ms on all three routes, and the repository's performance-score gate remains 95. No threshold was lowered. The earlier single cold baseline (home LCP 4,355 ms) must not be used to claim a 23% improvement: the paired control does not support it. Candidate CLS remained 0 on home/catalogue and approximately 0.010 on mobile Studio.

The bounded target capacity run used 1,000 pre-authenticated users, staggered arrivals and 2–5 second think times on a single local server/IP. It measured 60 seconds of workload and finished outstanding iterations in 65 seconds: **17,284 requests; 16,548 HTTP 200; 736 HTTP 429; zero 5xx or transport failures**. Successful-read p50/p95/p99 was **5/373/878 ms**; successful-write p50/p95/p99 was **10/655/1,029 ms**. Read p95 (300 ms), write p95 (500 ms) and write p99 (1,000 ms) targets failed. Sampled server RSS peaked at 355.2 MiB; database connections peaked at four (three application plus one monitor). Authentication setup is excluded from throughput and clears fixture rate limits; rate limits remain enforced throughout measurement. Shared-IP throttling is expected protection, but still prevents this workload from passing. These results do not demonstrate sustained or distributed 1,000-user capacity.

Before the decorative-loading change, screenshot comparison found 34/38 exact matches. Two preview differences were below the directive's 0.1% tolerance (0.0019% and 0.0575%). The two account differences (0.43% desktop and 0.31% mobile) were visually inspected: they were the random fixture email text in the identity card/form, with identical image dimensions and layout. The strict comparator still reports these differences; they have not been relabelled as pixel-exact passes. Final offscreen artwork timing is separately checked by scrolling the section into view.

## Open release work

This is an application-wide audit and remediation pass, not certification that every source file satisfies every directive. Automated checks cover representative user journeys and adversarial boundaries; they do not establish all manual, sustained-load or hosted operational requirements. Existing topic-level history remains in `implementation-tracker.csv` and `checklist-20-1024.csv`.

| Severity | Remaining requirement / impact | Owner and next action | Acceptance |
| --- | --- | --- | --- |
| High | Mobile LCP and performance gate fail; slower first content on constrained devices | Frontend engineering: inspect the remaining critical resource/render path, retain the current visual identity, repeat controlled samples | Required mobile LCP/FCP/performance budgets pass; retain before/after traces |
| High | 1,000-user capacity is not established by functional tests | Backend/platform engineering: use the target result to design distributed hosted load, followed by sustained/spike/soak runs | Required latency/error/resource budgets pass without disabling protections |
| Medium | Pixel comparison is nondeterministic for generated account identities; physical devices and assistive technology have not been freshly verified | QA: add stable visual fixtures in isolated databases, then run the documented manual matrix | Reproducible screenshots and recorded manual acceptance |
| Medium | Some shared loading states still need individual visual review against the directive's exact layout-matching requirement | Frontend/QA: compare each catalogue, saved-design and artwork loading/empty/error state | Each applicable state is layout-matched, accessible and verified under delay/failure |
| High | Hosted CI, live providers, operational restore/alerts and release acceptance remain separate | Release owner: run required checks on the exact reviewed revision and execute existing activation/runbooks | Evidence tied to artifact/configuration/schema identity; approved operational ownership |

Next review: 5 December 2026, or before release, whichever comes first. No release exception is implied by this report.

## Release boundaries

Production provider activation, merchant/refund policy, actual mail delivery, branch protection, operational alert recipients, coordinated hosted restore and real-device assistive technology remain environment/owner acceptance tasks. Local test-provider behavior does not establish those facts. A short load run does not prove sustained 1,000-user capacity, field p75 Web Vitals, or monthly availability. These items must remain open unless their corresponding evidence is collected.
