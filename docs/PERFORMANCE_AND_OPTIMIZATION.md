# Performance and optimization

Applies to every route, editor interaction, API, database query, media path, background worker and deployment resource. Measure the affected baseline before optimizing; avoid unmeasured abstraction or cache complexity.

## Application targets

| Target                                                   | Acceptance measurement                                                                    |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| LCP ≤ 2.5 seconds                                        | Representative routes and devices; field p75 where available                              |
| INP ≤ 200 milliseconds                                   | Real typing, click, drag and navigation interactions; Lighthouse alone is insufficient    |
| CLS ≤ 0.1                                                | Fonts, media, loading-to-content and error/state transitions                              |
| Lighthouse performance ≥ 90                              | Document build, device/network profile, route and sample count                            |
| Accessibility ≥ 95; best practices ≥ 95; public SEO ≥ 90 | Automated thresholds supplement manual checks; private pages intentionally stay unindexed |
| 1,000 concurrent users                                   | Documented capacity acceptance workload; a target, not an established capability          |

## Frontend and media

Budget initial JavaScript, route CSS, fonts, image bytes, memory and long tasks per surface. Keep heavy Studio/render/export and private admin modules out of public startup paths. Lazy-load noncritical code/media; prioritize genuinely critical above-the-fold resources. Memoize or virtualize only when measurements justify it.

Serve appropriately sized compressed images with explicit dimensions/aspect ratios and suitable responsive formats. Preserve output quality and purchased-original requirements; a small catalogue preview is not a fulfilment asset. Use immutable revision/hash addressing and deliberate CDN/browser caching for public assets. Never share-cache personalized documents or private API responses.

Measure input latency during text fitting, multilanguage editing, drag/resize and page changes. Batch DOM reads/writes, avoid avoidable rerenders, dispose resources on navigation and keep memory bounded across repeated editor visits. Loading placeholders should preserve geometry rather than conceal slow or failed requests.

## Server, database and workers

Record API p50/p95/p99 latency, error/timeout rate, payload size, query duration/count, pool waits and resource usage. Establish route-specific latency budgets from the actual workload. Bound query pages, concurrency, connections, decoded media, external requests and worker batches. Inspect query plans and pool pressure before changing indexes, cache behavior or capacity.

Measure queue age, retry/dead/uncertain counts and render/send duration independently of HTTP speed. Load tests must include realistic catalogue reads, authenticated cart edits, checkout verification, uploads and background work with isolated test providers. Monitor CPU, memory, DB connections/locks, storage throughput and provider quotas under sustained, spike and soak profiles.

Current module limits are configuration/contract facts, not global performance targets: admin uses 20-row pagination and 512 KiB source chunks with a 300 MiB limit; other routes have their own bounds. Changing a bound requires resource and failure-path validation.

## Evidence and regression

Use `test:performance`, `test:performance:regression`, `test:lighthouse`, `test:load` and the capacity suites defined in `scripts/backend/quality.ts` as appropriate. Retain the exact artifact/configuration, warm/cold cache conditions, device/browser, network profile, sample count and before/after results. Track regressions even when aggregate scores improve. A development screenshot or short smoke load does not prove production capacity.
