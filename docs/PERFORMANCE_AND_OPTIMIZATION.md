# Performance and optimization

Applies to every route, editor interaction, API, database query, media path, background worker and deployment resource. Measure the affected baseline before optimizing; avoid unmeasured abstraction or cache complexity.

## Application targets

| Target                                                                                            | Acceptance measurement                                                                                                     |
| ------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| LCP ≤ 2.5 seconds                                                                                 | Representative routes and devices; field p75 where available                                                               |
| INP ≤ 200 milliseconds                                                                            | Real typing, click, drag and navigation interactions; Lighthouse alone is insufficient                                     |
| CLS ≤ 0.1                                                                                         | Fonts, media, loading-to-content and error/state transitions                                                               |
| Lighthouse performance ≥ 90                                                                       | Document build, device/network profile, route and sample count                                                             |
| Accessibility ≥ 95; best practices ≥ 95; public SEO ≥ 90                                          | Automated thresholds supplement manual checks; private pages intentionally stay unindexed                                  |
| 1,000 concurrent users                                                                            | Documented capacity acceptance workload; a target, not an established capability                                           |
| Ordinary lightweight API p95 ≤ 300 ms; p99 ≤ 1 second                                             | Measure successful responses, failures and throttling separately under representative load                                 |
| Application availability ≥ 99.9% monthly                                                          | External monitoring over a complete calendar month; local tests cannot establish availability                              |
| Zero duplicate financial operations, unhandled critical exceptions or critical workflow data loss | Financial reconciliation, exception monitoring and recovery verification; a zero count in one test is not production proof |

These are release and operational targets, not claims of current performance. Existing stricter repository gates remain authoritative: do not lower them to the directive's minimums to make a run pass.

## Frontend and media

Budget initial JavaScript, route CSS, fonts, image bytes, memory and long tasks per surface. Keep heavy Studio/render/export and private admin modules out of public startup paths. Lazy-load noncritical code/media; prioritize genuinely critical above-the-fold resources. Memoize or virtualize only when measurements justify it.

Custom public route styles are minified during the existing bundle-generation step using Next's installed CSS minifier and PostCSS, with Next's color-minification setting preserved. Content hashes describe the minified bytes; editable CSS sources and route ordering remain authoritative. Development/build configuration awaits bundle generation; production-server configuration neither imports the compiler nor regenerates files. Recheck screenshot parity and browser behavior when changing this pipeline or upgrading its compiler dependencies.

The initial-paint scheduler releases image event listeners and PerformanceObservers on actual paint, image error or its two-second interactivity deadline. A deadline must release the pending resources as well as the awaiting caller; late image responses must not restart startup work.

Serve appropriately sized compressed images with explicit dimensions/aspect ratios and suitable responsive formats. Preserve output quality and purchased-original requirements; a small catalogue preview is not a fulfilment asset. Use immutable revision/hash addressing and deliberate CDN/browser caching for public assets. Never share-cache personalized documents or private API responses.

Measure input latency during text fitting, multilanguage editing, drag/resize and page changes. Batch DOM reads/writes, avoid avoidable rerenders, dispose resources on navigation and keep memory bounded across repeated editor visits. Loading placeholders should preserve geometry rather than conceal slow or failed requests.

## Server, database and workers

Record API p50/p95/p99 latency, error/timeout rate, payload size, query duration/count, pool waits and resource usage. Establish route-specific latency budgets from the actual workload. Bound query pages, concurrency, connections, decoded media, external requests and worker batches. Inspect query plans and pool pressure before changing indexes, cache behavior or capacity.

Measure queue age, retry/dead/uncertain counts and render/send duration independently of HTTP speed. Load tests must include realistic catalogue reads, authenticated cart edits, checkout verification, uploads and background work with isolated test providers. Monitor CPU, memory, DB connections/locks, storage throughput and provider quotas under sustained, spike and soak profiles.

Current module limits are configuration/contract facts, not global performance targets: admin uses 20-row pagination and 512 KiB source chunks with a 300 MiB limit; other routes have their own bounds. Changing a bound requires resource and failure-path validation.

## Evidence and regression

Use `test:performance`, `test:performance:regression`, `test:lighthouse`, `test:load` and the capacity suites defined in `scripts/backend/quality.ts` as appropriate. Retain the exact artifact/configuration, warm/cold cache conditions, device/browser, network profile, sample count and before/after results. Track regressions even when aggregate scores improve. A development screenshot or short smoke load does not prove production capacity.

`VIZHA_CAPACITY_PROFILE=target npm run test:quality -- capacity` runs a bounded 60-second local workload with 1,000 authenticated synthetic users. The harness reports p50/p95/p99, errors, throttling, memory and database connections. Its normal rate limits remain enabled, including the shared loopback-IP limit. A failed local target run requires investigation; do not bypass those controls to obtain a passing result. The separate sustained, spike and soak profiles and representative hosted/provider workloads remain necessary for capacity acceptance.
