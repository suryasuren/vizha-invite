# Performance test results

Evidence is from local production builds and disposable browser profiles. PASS is limited to the named test and its recorded conditions. FAIL means the stated check failed. NOT TESTED means no verification. BLOCKED means the stated environment or service is unavailable. **Overall release sign-off: BLOCKED.** Physical devices and field P75 data are unavailable; remaining failures are listed separately.

## Reproduction and evidence

See [test instructions](tests/performance/README.md). Reports are generated from actual JSON artifacts, not estimates. `performance-results/` contains screenshots, Lighthouse JSON, browser event entries, source/control inventory, regression results and HTTP measurements. The original build is retained at `/private/tmp/vizha-performance-baseline`.

## Route startup

| Route | Width | Baseline LCP ms | Optimized LCP ms | FCP ms | TTFB ms | CLS | Smoke status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| / | 1440 | 300.00 | 248.00 | 248.00 | 7.80 | 0.00 | PASS |
| /e-invitations.html | 1440 | 136.00 | 80.00 | 56.00 | 1.30 | 0.04 | PASS |
| /login/ | 1440 | 72.00 | 60.00 | 44.00 | 1.70 | 0.00 | PASS |
| /account/ | 1440 | 56.00 | 64.00 | 44.00 | 2.00 | 0.00 | PASS |
| /studio/?design=1101&language=ta | 1440 | 184.00 | 180.00 | 44.00 | 1.50 | 0.15 | PASS |
| /help/ | 1440 | 44.00 | 52.00 | 52.00 | 1.90 | 0.00 | PASS |
| /about/ | 1440 | 52.00 | 56.00 | 56.00 | 2.00 | 0.01 | PASS |
| /printing/ | 1440 | 56.00 | 44.00 | 44.00 | 7.30 | 0.00 | PASS |
| /privacy/ | 1440 | 52.00 | 48.00 | 48.00 | 1.50 | 0.00 | PASS |
| /shipping/ | 1440 | 48.00 | 56.00 | 56.00 | 2.30 | 0.00 | PASS |
| /refunds/ | 1440 | 60.00 | 64.00 | 64.00 | 1.60 | 0.01 | PASS |
| /terms/ | 1440 | 48.00 | 48.00 | 48.00 | 1.70 | 0.00 | PASS |
| / | 390 | 88.00 | 56.00 | 56.00 | 1.50 | 0.00 | PASS |
| /e-invitations.html | 390 | 104.00 | 68.00 | 44.00 | 1.90 | 0.00 | PASS |
| /login/ | 390 | 44.00 | 52.00 | 52.00 | 1.70 | 0.00 | PASS |
| /account/ | 390 | 76.00 | 60.00 | 44.00 | 1.40 | 0.00 | PASS |
| /studio/?design=1101&language=ta | 390 | 188.00 | 180.00 | 60.00 | 2.10 | 0.00 | PASS |
| /help/ | 390 | 52.00 | 44.00 | 44.00 | 2.10 | 0.00 | PASS |
| /about/ | 390 | 52.00 | 44.00 | 44.00 | 2.70 | 0.00 | PASS |
| /printing/ | 390 | 56.00 | 48.00 | 48.00 | 4.60 | 0.00 | PASS |
| /privacy/ | 390 | 56.00 | 56.00 | 56.00 | 1.50 | 0.00 | PASS |
| /shipping/ | 390 | 56.00 | 52.00 | 52.00 | 1.40 | 0.00 | PASS |
| /refunds/ | 390 | 44.00 | 68.00 | 68.00 | 3.90 | 0.00 | PASS |
| /terms/ | 390 | 80.00 | 40.00 | 40.00 | 1.70 | 0.00 | PASS |

## Lighthouse lab runs

| Route | Profile | Before score | After score | Before LCP | After LCP | FCP | TBT | CLS | LCP/CLS/TBT targets |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| / | mobile | 71.00 | 75.00 | 19517.07 | 17497.22 | 1395.33 | 0.00 | 0.00 | FAIL |
| /e-invitations.html | mobile | 69.00 | 74.00 | 26780.09 | 24530.13 | 1202.56 | 0.00 | 0.07 | FAIL |
| /studio/?design=1101&language=ta | mobile | 63.00 | 74.00 | 8942.20 | 4821.39 | 1515.52 | 0.00 | 0.18 | FAIL |
| / | desktop | 78.00 | 79.00 | 4476.63 | 4246.75 | 322.70 | 0.00 | 0.00 | FAIL |
| /e-invitations.html | desktop | 76.00 | 75.00 | 6057.55 | 6828.63 | 284.31 | 0.00 | 0.04 | FAIL |
| /studio/?design=1101&language=ta | desktop | 87.00 | 93.00 | 1660.03 | 933.75 | 365.92 | 0.00 | 0.16 | FAIL |

Exact CPU/network settings and browser/version are embedded in each Lighthouse JSON. One run per route/profile does not establish percentile compliance. No actual field INP/P75 is available. Do not interpret the score as interaction fluidity.


## Isolated rendering workload

| Build | Workload | P50 ms | P95 ms | Same card node retained |
| --- | --- | --- | --- | --- |
| baseline | 30 identical catalogue renders, one per animation frame; synthetic JS cost, not field INP | 1.50 | 1.60 | False |
| optimized | 30 identical catalogue renders, one per animation frame; synthetic JS cost, not field INP | 0.20 | 0.40 | True |

These 30-render synthetic samples measure JavaScript execution cost only, not field latency.

## Browser interaction, memory and recovery regressions

| Check | Browser/version | Result | Actual result or failure |
| --- | --- | --- | --- |
| chromium catalogue tabs, refresh, history state | chromium 157.0.8103.52 | PASS | {'count': 3} |
| chromium dropdown Escape preserves dialog and focus | chromium 157.0.8103.52 | PASS | Nested Escape and dialog dismissal passed |
| chromium stable card nodes after repeated language updates | chromium 157.0.8103.52 | PASS | {'updates': 20, 'retained': True} |
| chromium request deduplication, timeout, retry | chromium 157.0.8103.52 | PASS | {'same': True, 'dedupeCalls': 1, 'aborted': True, 'calls': 3} |
| chromium studio edit, drag, autosave, undo and preview | chromium 157.0.8103.52 | PASS | {'initial': {'x': 71, 'y': 117}, 'final': {'x': 121.64308681672026, 'y': 153.17363344051446}} |
| 100 search modal cycles: retained DOM and heap | chromium 157.0.8103.52 | PASS | {'before': {'documents': 10, 'nodes': 1152, 'jsEventListeners': 52}, 'after': {'documents': 10, 'nodes': 1421, 'jsEventListeners': 65}, 'heapBefore': {'usedSize': 1592356, 'totalSize': 2359296, 'embedderHeapUsedSize': 5168760, 'backingStorageSize': 134633}, 'heapAfter': {'usedSize': 2393584, 'totalSize': 2949120, 'embedderHeapUsedSize': 5249264, 'backingStorageSize': 135078}, 'cycles': 100} |
| monitoring bounded samples and finite frame collection | chromium 157.0.8103.52 | PASS | {'route': '/', 'viewport': 'desktop', 'network': '4g', 'vitals': [{'name': 'TTFB', 'value': 1.2000000029802322, 'rating': 'good', 'id': 'v6-1794505924132-4796812494988', 'navigationType': 'navigate'}, {'name': 'FCP', 'value': 36, 'rating': 'good', 'id': 'v6-1794505924132-8506583076141', 'navigationType': 'navigate'}], 'longTasks': {'count': 0, 'total': 0, 'max': 0}, 'samples': [{'route': '/', 'viewport': 'desktop', 'network': '4g', 'name': 'TTFB', 'value': 1.2000000029802322, 'rating': 'good', 'id': 'v6-1794505924132-4796812494988', 'navigationType': 'navigate'}, {'route': '/', 'viewport': 'desktop', 'network': '4g', 'name': 'FCP', 'value': 36, 'rating': 'good', 'id': 'v6-1794505924132-8506583076141', 'navigationType': 'navigate'}, {'route': '/', 'viewport': 'desktop', 'network': '4g', 'name': 'frame-sample', 'count': 9, 'p50': 16.69999999999999, 'p75': 16.700000000000003, 'p90': 16.700000000000017, 'p95': 16.700000000000017, 'max': 16.700000000000017}]} |
| firefox catalogue tabs, refresh, history state | firefox 153.0 | PASS | {'count': 3} |
| firefox dropdown Escape preserves dialog and focus | firefox 153.0 | PASS | Nested Escape and dialog dismissal passed |
| firefox stable card nodes after repeated language updates | firefox 153.0 | PASS | {'updates': 20, 'retained': True} |
| firefox request deduplication, timeout, retry | firefox 153.0 | PASS | {'same': True, 'dedupeCalls': 1, 'aborted': True, 'calls': 3} |
| firefox studio edit, drag, autosave, undo and preview | firefox 153.0 | PASS | {'initial': {'x': 71, 'y': 116.98333740234375}, 'final': {'x': 121.64308681672026, 'y': 153.15697084285821}} |
| webkit catalogue tabs, refresh, history state | webkit 26.5 | PASS | {'count': 3} |
| webkit dropdown Escape preserves dialog and focus | webkit 26.5 | PASS | Nested Escape and dialog dismissal passed |
| webkit stable card nodes after repeated language updates | webkit 26.5 | PASS | {'updates': 20, 'retained': True} |
| webkit request deduplication, timeout, retry | webkit 26.5 | PASS | {'same': True, 'dedupeCalls': 1, 'aborted': True, 'calls': 3} |
| webkit studio edit, drag, autosave, undo and preview | webkit 26.5 | PASS | {'initial': {'x': 71, 'y': 117}, 'final': {'x': 121.64308681672026, 'y': 153.17363344051446}} |

## Responsive matrix

131 PASS, 1 FAIL, 0 NOT TESTED, 0 BLOCKED

| Browser | Version | Route | Viewport / DPR | Result | Actual |
| --- | --- | --- | --- | --- | --- |
| chromium | 157.0.8103.52 | / | 320×740 / 1 | PASS | {'scrollWidth': 320, 'innerWidth': 320, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /e-invitations.html | 320×740 / 1 | PASS | {'scrollWidth': 320, 'innerWidth': 320, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /login/ | 320×740 / 1 | PASS | {'scrollWidth': 320, 'innerWidth': 320, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /account/ | 320×740 / 1 | PASS | {'scrollWidth': 320, 'innerWidth': 320, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /studio/?design=1101&language=ta | 320×740 / 1 | FAIL | {'scrollWidth': 371, 'innerWidth': 320, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /help/ | 320×740 / 1 | PASS | {'scrollWidth': 320, 'innerWidth': 320, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /about/ | 320×740 / 1 | PASS | {'scrollWidth': 320, 'innerWidth': 320, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /printing/ | 320×740 / 1 | PASS | {'scrollWidth': 320, 'innerWidth': 320, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /privacy/ | 320×740 / 1 | PASS | {'scrollWidth': 320, 'innerWidth': 320, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /shipping/ | 320×740 / 1 | PASS | {'scrollWidth': 320, 'innerWidth': 320, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /refunds/ | 320×740 / 1 | PASS | {'scrollWidth': 320, 'innerWidth': 320, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /terms/ | 320×740 / 1 | PASS | {'scrollWidth': 320, 'innerWidth': 320, 'brokenImages': []} |
| chromium | 157.0.8103.52 | / | 430×932 / 2 | PASS | {'scrollWidth': 430, 'innerWidth': 430, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /e-invitations.html | 430×932 / 2 | PASS | {'scrollWidth': 430, 'innerWidth': 430, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /login/ | 430×932 / 2 | PASS | {'scrollWidth': 430, 'innerWidth': 430, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /account/ | 430×932 / 2 | PASS | {'scrollWidth': 430, 'innerWidth': 430, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /studio/?design=1101&language=ta | 430×932 / 2 | PASS | {'scrollWidth': 430, 'innerWidth': 430, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /help/ | 430×932 / 2 | PASS | {'scrollWidth': 430, 'innerWidth': 430, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /about/ | 430×932 / 2 | PASS | {'scrollWidth': 430, 'innerWidth': 430, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /printing/ | 430×932 / 2 | PASS | {'scrollWidth': 430, 'innerWidth': 430, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /privacy/ | 430×932 / 2 | PASS | {'scrollWidth': 430, 'innerWidth': 430, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /shipping/ | 430×932 / 2 | PASS | {'scrollWidth': 430, 'innerWidth': 430, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /refunds/ | 430×932 / 2 | PASS | {'scrollWidth': 430, 'innerWidth': 430, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /terms/ | 430×932 / 2 | PASS | {'scrollWidth': 430, 'innerWidth': 430, 'brokenImages': []} |
| chromium | 157.0.8103.52 | / | 844×390 / 1 | PASS | {'scrollWidth': 844, 'innerWidth': 844, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /e-invitations.html | 844×390 / 1 | PASS | {'scrollWidth': 844, 'innerWidth': 844, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /login/ | 844×390 / 1 | PASS | {'scrollWidth': 844, 'innerWidth': 844, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /account/ | 844×390 / 1 | PASS | {'scrollWidth': 844, 'innerWidth': 844, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /studio/?design=1101&language=ta | 844×390 / 1 | PASS | {'scrollWidth': 844, 'innerWidth': 844, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /help/ | 844×390 / 1 | PASS | {'scrollWidth': 844, 'innerWidth': 844, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /about/ | 844×390 / 1 | PASS | {'scrollWidth': 844, 'innerWidth': 844, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /printing/ | 844×390 / 1 | PASS | {'scrollWidth': 844, 'innerWidth': 844, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /privacy/ | 844×390 / 1 | PASS | {'scrollWidth': 844, 'innerWidth': 844, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /shipping/ | 844×390 / 1 | PASS | {'scrollWidth': 844, 'innerWidth': 844, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /refunds/ | 844×390 / 1 | PASS | {'scrollWidth': 844, 'innerWidth': 844, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /terms/ | 844×390 / 1 | PASS | {'scrollWidth': 844, 'innerWidth': 844, 'brokenImages': []} |
| chromium | 157.0.8103.52 | / | 768×1024 / 1 | PASS | {'scrollWidth': 768, 'innerWidth': 768, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /e-invitations.html | 768×1024 / 1 | PASS | {'scrollWidth': 768, 'innerWidth': 768, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /login/ | 768×1024 / 1 | PASS | {'scrollWidth': 768, 'innerWidth': 768, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /account/ | 768×1024 / 1 | PASS | {'scrollWidth': 768, 'innerWidth': 768, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /studio/?design=1101&language=ta | 768×1024 / 1 | PASS | {'scrollWidth': 768, 'innerWidth': 768, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /help/ | 768×1024 / 1 | PASS | {'scrollWidth': 768, 'innerWidth': 768, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /about/ | 768×1024 / 1 | PASS | {'scrollWidth': 768, 'innerWidth': 768, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /printing/ | 768×1024 / 1 | PASS | {'scrollWidth': 768, 'innerWidth': 768, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /privacy/ | 768×1024 / 1 | PASS | {'scrollWidth': 768, 'innerWidth': 768, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /shipping/ | 768×1024 / 1 | PASS | {'scrollWidth': 768, 'innerWidth': 768, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /refunds/ | 768×1024 / 1 | PASS | {'scrollWidth': 768, 'innerWidth': 768, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /terms/ | 768×1024 / 1 | PASS | {'scrollWidth': 768, 'innerWidth': 768, 'brokenImages': []} |
| chromium | 157.0.8103.52 | / | 1024×768 / 1 | PASS | {'scrollWidth': 1024, 'innerWidth': 1024, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /e-invitations.html | 1024×768 / 1 | PASS | {'scrollWidth': 1024, 'innerWidth': 1024, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /login/ | 1024×768 / 1 | PASS | {'scrollWidth': 1024, 'innerWidth': 1024, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /account/ | 1024×768 / 1 | PASS | {'scrollWidth': 1024, 'innerWidth': 1024, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /studio/?design=1101&language=ta | 1024×768 / 1 | PASS | {'scrollWidth': 1024, 'innerWidth': 1024, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /help/ | 1024×768 / 1 | PASS | {'scrollWidth': 1024, 'innerWidth': 1024, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /about/ | 1024×768 / 1 | PASS | {'scrollWidth': 1024, 'innerWidth': 1024, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /printing/ | 1024×768 / 1 | PASS | {'scrollWidth': 1024, 'innerWidth': 1024, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /privacy/ | 1024×768 / 1 | PASS | {'scrollWidth': 1024, 'innerWidth': 1024, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /shipping/ | 1024×768 / 1 | PASS | {'scrollWidth': 1024, 'innerWidth': 1024, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /refunds/ | 1024×768 / 1 | PASS | {'scrollWidth': 1024, 'innerWidth': 1024, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /terms/ | 1024×768 / 1 | PASS | {'scrollWidth': 1024, 'innerWidth': 1024, 'brokenImages': []} |
| chromium | 157.0.8103.52 | / | 1920×1080 / 1 | PASS | {'scrollWidth': 1920, 'innerWidth': 1920, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /e-invitations.html | 1920×1080 / 1 | PASS | {'scrollWidth': 1920, 'innerWidth': 1920, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /login/ | 1920×1080 / 1 | PASS | {'scrollWidth': 1920, 'innerWidth': 1920, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /account/ | 1920×1080 / 1 | PASS | {'scrollWidth': 1920, 'innerWidth': 1920, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /studio/?design=1101&language=ta | 1920×1080 / 1 | PASS | {'scrollWidth': 1920, 'innerWidth': 1920, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /help/ | 1920×1080 / 1 | PASS | {'scrollWidth': 1920, 'innerWidth': 1920, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /about/ | 1920×1080 / 1 | PASS | {'scrollWidth': 1920, 'innerWidth': 1920, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /printing/ | 1920×1080 / 1 | PASS | {'scrollWidth': 1920, 'innerWidth': 1920, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /privacy/ | 1920×1080 / 1 | PASS | {'scrollWidth': 1920, 'innerWidth': 1920, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /shipping/ | 1920×1080 / 1 | PASS | {'scrollWidth': 1920, 'innerWidth': 1920, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /refunds/ | 1920×1080 / 1 | PASS | {'scrollWidth': 1920, 'innerWidth': 1920, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /terms/ | 1920×1080 / 1 | PASS | {'scrollWidth': 1920, 'innerWidth': 1920, 'brokenImages': []} |
| chromium | 157.0.8103.52 | / | 2560×1080 / 1 | PASS | {'scrollWidth': 2560, 'innerWidth': 2560, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /e-invitations.html | 2560×1080 / 1 | PASS | {'scrollWidth': 2560, 'innerWidth': 2560, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /login/ | 2560×1080 / 1 | PASS | {'scrollWidth': 2560, 'innerWidth': 2560, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /account/ | 2560×1080 / 1 | PASS | {'scrollWidth': 2560, 'innerWidth': 2560, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /studio/?design=1101&language=ta | 2560×1080 / 1 | PASS | {'scrollWidth': 2560, 'innerWidth': 2560, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /help/ | 2560×1080 / 1 | PASS | {'scrollWidth': 2560, 'innerWidth': 2560, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /about/ | 2560×1080 / 1 | PASS | {'scrollWidth': 2560, 'innerWidth': 2560, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /printing/ | 2560×1080 / 1 | PASS | {'scrollWidth': 2560, 'innerWidth': 2560, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /privacy/ | 2560×1080 / 1 | PASS | {'scrollWidth': 2560, 'innerWidth': 2560, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /shipping/ | 2560×1080 / 1 | PASS | {'scrollWidth': 2560, 'innerWidth': 2560, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /refunds/ | 2560×1080 / 1 | PASS | {'scrollWidth': 2560, 'innerWidth': 2560, 'brokenImages': []} |
| chromium | 157.0.8103.52 | /terms/ | 2560×1080 / 1 | PASS | {'scrollWidth': 2560, 'innerWidth': 2560, 'brokenImages': []} |
| firefox | 153.0 | / | 1440×900 / 1 | PASS | {'scrollWidth': 1440, 'innerWidth': 1440, 'brokenImages': []} |
| firefox | 153.0 | /e-invitations.html | 1440×900 / 1 | PASS | {'scrollWidth': 1440, 'innerWidth': 1440, 'brokenImages': []} |
| firefox | 153.0 | /login/ | 1440×900 / 1 | PASS | {'scrollWidth': 1440, 'innerWidth': 1440, 'brokenImages': []} |
| firefox | 153.0 | /account/ | 1440×900 / 1 | PASS | {'scrollWidth': 1440, 'innerWidth': 1440, 'brokenImages': []} |
| firefox | 153.0 | /studio/?design=1101&language=ta | 1440×900 / 1 | PASS | {'scrollWidth': 1440, 'innerWidth': 1440, 'brokenImages': []} |
| firefox | 153.0 | /help/ | 1440×900 / 1 | PASS | {'scrollWidth': 1440, 'innerWidth': 1440, 'brokenImages': []} |
| firefox | 153.0 | /about/ | 1440×900 / 1 | PASS | {'scrollWidth': 1440, 'innerWidth': 1440, 'brokenImages': []} |
| firefox | 153.0 | /printing/ | 1440×900 / 1 | PASS | {'scrollWidth': 1440, 'innerWidth': 1440, 'brokenImages': []} |
| firefox | 153.0 | /privacy/ | 1440×900 / 1 | PASS | {'scrollWidth': 1440, 'innerWidth': 1440, 'brokenImages': []} |
| firefox | 153.0 | /shipping/ | 1440×900 / 1 | PASS | {'scrollWidth': 1440, 'innerWidth': 1440, 'brokenImages': []} |
| firefox | 153.0 | /refunds/ | 1440×900 / 1 | PASS | {'scrollWidth': 1440, 'innerWidth': 1440, 'brokenImages': []} |
| firefox | 153.0 | /terms/ | 1440×900 / 1 | PASS | {'scrollWidth': 1440, 'innerWidth': 1440, 'brokenImages': []} |
| firefox | 153.0 | / | 390×844 / 1 | PASS | {'scrollWidth': 390, 'innerWidth': 390, 'brokenImages': []} |
| firefox | 153.0 | /e-invitations.html | 390×844 / 1 | PASS | {'scrollWidth': 390, 'innerWidth': 390, 'brokenImages': []} |
| firefox | 153.0 | /login/ | 390×844 / 1 | PASS | {'scrollWidth': 390, 'innerWidth': 390, 'brokenImages': []} |
| firefox | 153.0 | /account/ | 390×844 / 1 | PASS | {'scrollWidth': 390, 'innerWidth': 390, 'brokenImages': []} |
| firefox | 153.0 | /studio/?design=1101&language=ta | 390×844 / 1 | PASS | {'scrollWidth': 390, 'innerWidth': 390, 'brokenImages': []} |
| firefox | 153.0 | /help/ | 390×844 / 1 | PASS | {'scrollWidth': 390, 'innerWidth': 390, 'brokenImages': []} |
| firefox | 153.0 | /about/ | 390×844 / 1 | PASS | {'scrollWidth': 390, 'innerWidth': 390, 'brokenImages': []} |
| firefox | 153.0 | /printing/ | 390×844 / 1 | PASS | {'scrollWidth': 390, 'innerWidth': 390, 'brokenImages': []} |
| firefox | 153.0 | /privacy/ | 390×844 / 1 | PASS | {'scrollWidth': 390, 'innerWidth': 390, 'brokenImages': []} |
| firefox | 153.0 | /shipping/ | 390×844 / 1 | PASS | {'scrollWidth': 390, 'innerWidth': 390, 'brokenImages': []} |
| firefox | 153.0 | /refunds/ | 390×844 / 1 | PASS | {'scrollWidth': 390, 'innerWidth': 390, 'brokenImages': []} |
| firefox | 153.0 | /terms/ | 390×844 / 1 | PASS | {'scrollWidth': 390, 'innerWidth': 390, 'brokenImages': []} |
| webkit | 26.5 | / | 1440×900 / 1 | PASS | {'scrollWidth': 1440, 'innerWidth': 1440, 'brokenImages': []} |
| webkit | 26.5 | /e-invitations.html | 1440×900 / 1 | PASS | {'scrollWidth': 1440, 'innerWidth': 1440, 'brokenImages': []} |
| webkit | 26.5 | /login/ | 1440×900 / 1 | PASS | {'scrollWidth': 1440, 'innerWidth': 1440, 'brokenImages': []} |
| webkit | 26.5 | /account/ | 1440×900 / 1 | PASS | {'scrollWidth': 1440, 'innerWidth': 1440, 'brokenImages': []} |
| webkit | 26.5 | /studio/?design=1101&language=ta | 1440×900 / 1 | PASS | {'scrollWidth': 1440, 'innerWidth': 1440, 'brokenImages': []} |
| webkit | 26.5 | /help/ | 1440×900 / 1 | PASS | {'scrollWidth': 1440, 'innerWidth': 1440, 'brokenImages': []} |
| webkit | 26.5 | /about/ | 1440×900 / 1 | PASS | {'scrollWidth': 1440, 'innerWidth': 1440, 'brokenImages': []} |
| webkit | 26.5 | /printing/ | 1440×900 / 1 | PASS | {'scrollWidth': 1440, 'innerWidth': 1440, 'brokenImages': []} |
| webkit | 26.5 | /privacy/ | 1440×900 / 1 | PASS | {'scrollWidth': 1440, 'innerWidth': 1440, 'brokenImages': []} |
| webkit | 26.5 | /shipping/ | 1440×900 / 1 | PASS | {'scrollWidth': 1440, 'innerWidth': 1440, 'brokenImages': []} |
| webkit | 26.5 | /refunds/ | 1440×900 / 1 | PASS | {'scrollWidth': 1440, 'innerWidth': 1440, 'brokenImages': []} |
| webkit | 26.5 | /terms/ | 1440×900 / 1 | PASS | {'scrollWidth': 1440, 'innerWidth': 1440, 'brokenImages': []} |
| webkit | 26.5 | / | 390×844 / 1 | PASS | {'scrollWidth': 390, 'innerWidth': 390, 'brokenImages': []} |
| webkit | 26.5 | /e-invitations.html | 390×844 / 1 | PASS | {'scrollWidth': 390, 'innerWidth': 390, 'brokenImages': []} |
| webkit | 26.5 | /login/ | 390×844 / 1 | PASS | {'scrollWidth': 390, 'innerWidth': 390, 'brokenImages': []} |
| webkit | 26.5 | /account/ | 390×844 / 1 | PASS | {'scrollWidth': 390, 'innerWidth': 390, 'brokenImages': []} |
| webkit | 26.5 | /studio/?design=1101&language=ta | 390×844 / 1 | PASS | {'scrollWidth': 390, 'innerWidth': 390, 'brokenImages': []} |
| webkit | 26.5 | /help/ | 390×844 / 1 | PASS | {'scrollWidth': 390, 'innerWidth': 390, 'brokenImages': []} |
| webkit | 26.5 | /about/ | 390×844 / 1 | PASS | {'scrollWidth': 390, 'innerWidth': 390, 'brokenImages': []} |
| webkit | 26.5 | /printing/ | 390×844 / 1 | PASS | {'scrollWidth': 390, 'innerWidth': 390, 'brokenImages': []} |
| webkit | 26.5 | /privacy/ | 390×844 / 1 | PASS | {'scrollWidth': 390, 'innerWidth': 390, 'brokenImages': []} |
| webkit | 26.5 | /shipping/ | 390×844 / 1 | PASS | {'scrollWidth': 390, 'innerWidth': 390, 'brokenImages': []} |
| webkit | 26.5 | /refunds/ | 390×844 / 1 | PASS | {'scrollWidth': 390, 'innerWidth': 390, 'brokenImages': []} |
| webkit | 26.5 | /terms/ | 390×844 / 1 | PASS | {'scrollWidth': 390, 'innerWidth': 390, 'brokenImages': []} |

## HTTP delivery and local concurrency

| Check | Result | Actual |
| --- | --- | --- |
| Brotli and gzip decode to exact source, cache validators and security headers | PASS | {'uncompressed': 71758, 'brotli': 19140, 'gzip': 20491, 'revalidationStatus': 304} |
| HEAD, unsupported method, missing route, quality-zero compression | PASS | Expected HTTP behavior |
| Local delivery concurrency (100 GETs; not production capacity) | PASS | {'requests': 100, 'p50': 9.443291000000002, 'p95': 9.806249999999999, 'p99': 10.068207999999998} |

## Accessibility findings

| Route | Width | Rule | Affected nodes | Status |
| --- | --- | --- | --- | --- |
| / | 1440 | color-contrast | [['#featured-position'], ['.fs-footer > span:nth-child(2)']] | FAIL |
| /e-invitations.html | 1440 | color-contrast | [['aside > div > p']] | FAIL |
| /studio/?design=1101&language=ta | 1440 | target-size | [['div[aria-label="Opening line"]'], ['div[data-layer="layer-mwdunjvs-l2tfb"][aria-label="Blessing divider"][role="button"]'], ['div[aria-label="Ampersand"]'], ['div[data-layer="layer-mwdunjvs-oujnb"][aria-label="Blessing divider"][role="button"]'], ['div[aria-label="Time label"]'], ['div[aria-label="Time"]'], ['div[aria-label="Venue label"]'], ['div[aria-label="Venue"]']] | FAIL |
| / | 390 | color-contrast | [['.is-available > span'], ['li:nth-child(2) > .vh-invite-format > span'], ['li:nth-child(3) > .vh-invite-format > span'], ['li:nth-child(4) > .vh-invite-format > span'], ['#featured-position'], ['.fs-footer > span:nth-child(2)']] | FAIL |
| /e-invitations.html | 390 | color-contrast | [['aside > div > p']] | FAIL |
| /studio/?design=1101&language=ta | 390 | target-size | [['div[aria-label="Opening line"]'], ['div[aria-label="Invitation heading"]'], ['div[data-layer="layer-mwduo7v7-szu7l"][aria-label="Blessing divider"][role="button"]'], ['div[aria-label="Ampersand"]'], ['div[data-layer="layer-mwduo7v7-39xow"][aria-label="Blessing divider"][role="button"]'], ['div[aria-label="Time label"]'], ['div[aria-label="Time"]'], ['div[aria-label="Venue label"]'], ['div[aria-label="Venue"]']] | FAIL |
| /help/ | 390 | color-contrast | [['section[data-faq-group="choose"] > header > .fq-num'], ['section[data-faq-group="personalise"] > header > .fq-num'], ['section[data-faq-group="saving"] > header > .fq-num'], ['section[data-faq-group="ordering"] > header > .fq-num'], ['section[data-faq-group="delivery"] > header > .fq-num']] | FAIL |

Other audited initial states had no violations in the selected axe rules. This is not a complete WCAG conformance result; screen-reader and manual checks remain unverified.


## Existing editor suites

| Suite | Result | Passed cases/groups | Failed cases/groups | Evidence |
| --- | --- | --- | --- | --- |
| domain-verify | PASS | 58 | 0 | ui-checks/studio/logs/domain-verify.log |
| verify | FAIL | 0 | 0 | ui-checks/studio/logs/verify.log |
| media-verify | PASS | 7 | 0 | ui-checks/studio/logs/media-verify.log |
| advanced-verify | FAIL | 0 | 0 | ui-checks/studio/logs/advanced-verify.log |
| reliability-verify | PASS | 7 | 0 | ui-checks/studio/logs/reliability-verify.log |
| creative-verify | FAIL | 0 | 0 | ui-checks/studio/logs/creative-verify.log |
| accessibility-verify | PASS | 4 | 0 | ui-checks/studio/logs/accessibility-verify.log |
| failure-verify | PASS | 37 | 0 | ui-checks/studio/logs/failure-verify.log |
| journey-verify | PASS | 34 | 0 | ui-checks/studio/logs/journey-verify.log |
| export-verify | PASS | 14 | 0 | ui-checks/studio/logs/export-verify.log |
| catalogue-verify | PASS | 231 | 0 | ui-checks/studio/logs/catalogue-verify.log |
| artwork-verify | PASS | 11 | 0 | ui-checks/studio/logs/artwork-verify.log |
| text-verify | PASS | 14 | 0 | ui-checks/studio/logs/text-verify.log |
| inspector-verify | PASS | 14 | 0 | ui-checks/studio/logs/inspector-verify.log |
| inspector-workflow-verify | PASS | 14 | 0 | ui-checks/studio/logs/inspector-workflow-verify.log |

The separate `npm run test:hero` check is **FAIL**: it expects the retired `.vh-invite-visual[role=img]` composition; current source uses a picture element. Evidence: `performance-results/hero-suite.log`. The same selector is absent in the unchanged baseline.


Suite process failures are FAIL even when the suite aborts before writing case results. Retired design fixtures are documented in remaining issues.

## Interaction and scroll samples

| Route | Width | Action samples | Frame intervals ms P50/P75/P90/P95/max | Intervals >20 ms | Heap evidence |
| --- | --- | --- | --- | --- | --- |
| / | 1440 | search open: 53.45; preview open: 130.70; preview language: 64.51; preview close: 32.00 | 16.70/16.70/16.70/16.80/16.80 | 0 | [{'name': 'Nodes', 'value': 2931}, {'name': 'LayoutCount', 'value': 0}, {'name': 'RecalcStyleCount', 'value': 0}, {'name': 'TaskDuration', 'value': 8e-06}, {'name': 'JSHeapUsedSize', 'value': 7983032}] |
| /e-invitations.html | 1440 | search open: 39.36; preview open: 129.81; preview language: 56.79; preview close: 32.16; occasion tab: 66.61 | 16.70/16.70/16.70/16.70/16.80 | 0 | [{'name': 'Nodes', 'value': 3247}, {'name': 'LayoutCount', 'value': 0}, {'name': 'RecalcStyleCount', 'value': 0}, {'name': 'TaskDuration', 'value': 7e-06}, {'name': 'JSHeapUsedSize', 'value': 8525044}] |
| /login/ | 1440 | create tab: 47.77; email submit: 65.21; code submit: 61.77 | 16.70/16.70/16.80/16.80/16.80 | 0 | [{'name': 'Nodes', 'value': 618}, {'name': 'LayoutCount', 'value': 0}, {'name': 'RecalcStyleCount', 'value': 0}, {'name': 'TaskDuration', 'value': 8e-06}, {'name': 'JSHeapUsedSize', 'value': 10750976}] |
| /account/ | 1440 | account saved: 68.04; account invitations: 39.41; account orders: 37.77; account settings: 40.46 | 16.70/16.70/16.70/16.80/16.80 | 0 | [{'name': 'Nodes', 'value': 1161}, {'name': 'LayoutCount', 'value': 0}, {'name': 'RecalcStyleCount', 'value': 0}, {'name': 'TaskDuration', 'value': 9e-06}, {'name': 'JSHeapUsedSize', 'value': 12801120}] |
| /studio/?design=1101&language=ta | 1440 | studio preview open: 74.67; studio preview close: 62.14 | 16.70/16.70/16.70/16.80/16.80 | 0 | [{'name': 'Nodes', 'value': 6897}, {'name': 'LayoutCount', 'value': 0}, {'name': 'RecalcStyleCount', 'value': 0}, {'name': 'TaskDuration', 'value': 6e-06}, {'name': 'JSHeapUsedSize', 'value': 17968484}] |
| /help/ | 1440 |  | 16.70/16.70/16.70/16.80/16.80 | 0 | [{'name': 'Nodes', 'value': 953}, {'name': 'LayoutCount', 'value': 0}, {'name': 'RecalcStyleCount', 'value': 0}, {'name': 'TaskDuration', 'value': 6e-06}, {'name': 'JSHeapUsedSize', 'value': 11498868}] |
| /about/ | 1440 |  | 16.70/16.70/16.70/16.80/16.80 | 0 | [{'name': 'Nodes', 'value': 827}, {'name': 'LayoutCount', 'value': 0}, {'name': 'RecalcStyleCount', 'value': 0}, {'name': 'TaskDuration', 'value': 6e-06}, {'name': 'JSHeapUsedSize', 'value': 11884664}] |
| /printing/ | 1440 |  | 16.70/16.70/16.70/16.70/16.80 | 0 | [{'name': 'Nodes', 'value': 925}, {'name': 'LayoutCount', 'value': 0}, {'name': 'RecalcStyleCount', 'value': 0}, {'name': 'TaskDuration', 'value': 5e-06}, {'name': 'JSHeapUsedSize', 'value': 12064432}] |
| /privacy/ | 1440 |  | 16.70/16.70/16.70/16.70/16.80 | 0 | [{'name': 'Nodes', 'value': 1186}, {'name': 'LayoutCount', 'value': 0}, {'name': 'RecalcStyleCount', 'value': 0}, {'name': 'TaskDuration', 'value': 5e-06}, {'name': 'JSHeapUsedSize', 'value': 16297548}] |
| /shipping/ | 1440 |  | 16.70/16.70/16.70/16.80/16.80 | 0 | [{'name': 'Nodes', 'value': 905}, {'name': 'LayoutCount', 'value': 0}, {'name': 'RecalcStyleCount', 'value': 0}, {'name': 'TaskDuration', 'value': 5e-06}, {'name': 'JSHeapUsedSize', 'value': 11650400}] |
| /refunds/ | 1440 |  | 16.70/16.70/16.80/16.80/16.80 | 0 | [{'name': 'Nodes', 'value': 1027}, {'name': 'LayoutCount', 'value': 0}, {'name': 'RecalcStyleCount', 'value': 0}, {'name': 'TaskDuration', 'value': 4e-06}, {'name': 'JSHeapUsedSize', 'value': 11449836}] |
| /terms/ | 1440 |  | 16.70/16.70/16.70/16.70/16.70 | 0 | [{'name': 'Nodes', 'value': 1080}, {'name': 'LayoutCount', 'value': 0}, {'name': 'RecalcStyleCount', 'value': 0}, {'name': 'TaskDuration', 'value': 6e-06}, {'name': 'JSHeapUsedSize', 'value': 13112136}] |
| / | 390 | search open: 53.37; preview open: 153.50; preview language: 63.50; preview close: 32.96 | 16.70/16.70/16.70/16.80/16.80 | 0 | [{'name': 'Nodes', 'value': 3095}, {'name': 'LayoutCount', 'value': 0}, {'name': 'RecalcStyleCount', 'value': 0}, {'name': 'TaskDuration', 'value': 9e-06}, {'name': 'JSHeapUsedSize', 'value': 8246508}] |
| /e-invitations.html | 390 | search open: 39.90; preview open: 140.06; preview language: 60.31; preview close: 32.19; occasion tab: 66.86 | 16.70/16.70/16.70/16.80/16.80 | 0 | [{'name': 'Nodes', 'value': 3267}, {'name': 'LayoutCount', 'value': 0}, {'name': 'RecalcStyleCount', 'value': 0}, {'name': 'TaskDuration', 'value': 4e-06}, {'name': 'JSHeapUsedSize', 'value': 22959592}] |
| /login/ | 390 | create tab: 41.69; email submit: 58.26; code submit: 58.05 | 16.70/16.70/16.70/16.70/16.80 | 0 | [{'name': 'Nodes', 'value': 617}, {'name': 'LayoutCount', 'value': 0}, {'name': 'RecalcStyleCount', 'value': 0}, {'name': 'TaskDuration', 'value': 3e-06}, {'name': 'JSHeapUsedSize', 'value': 10169144}] |
| /account/ | 390 | account saved: 70.61; account invitations: 47.69; account orders: 61.31; account settings: 60.82 | 16.70/16.70/16.70/16.80/33.30 | 1 | [{'name': 'Nodes', 'value': 1159}, {'name': 'LayoutCount', 'value': 0}, {'name': 'RecalcStyleCount', 'value': 0}, {'name': 'TaskDuration', 'value': 5e-06}, {'name': 'JSHeapUsedSize', 'value': 10800756}] |
| /studio/?design=1101&language=ta | 390 | studio preview open: 65.64; studio preview close: 50.91 | 16.70/16.70/16.70/16.70/16.80 | 0 | [{'name': 'Nodes', 'value': 5326}, {'name': 'LayoutCount', 'value': 0}, {'name': 'RecalcStyleCount', 'value': 0}, {'name': 'TaskDuration', 'value': 9e-06}, {'name': 'JSHeapUsedSize', 'value': 19199996}] |
| /help/ | 390 |  | 16.70/16.70/16.70/16.70/16.70 | 0 | [{'name': 'Nodes', 'value': 953}, {'name': 'LayoutCount', 'value': 0}, {'name': 'RecalcStyleCount', 'value': 0}, {'name': 'TaskDuration', 'value': 4e-06}, {'name': 'JSHeapUsedSize', 'value': 11609316}] |
| /about/ | 390 |  | 16.70/16.70/16.70/16.70/16.80 | 0 | [{'name': 'Nodes', 'value': 827}, {'name': 'LayoutCount', 'value': 0}, {'name': 'RecalcStyleCount', 'value': 0}, {'name': 'TaskDuration', 'value': 6e-06}, {'name': 'JSHeapUsedSize', 'value': 11682260}] |
| /printing/ | 390 |  | 16.70/16.70/16.70/16.80/16.80 | 0 | [{'name': 'Nodes', 'value': 925}, {'name': 'LayoutCount', 'value': 0}, {'name': 'RecalcStyleCount', 'value': 0}, {'name': 'TaskDuration', 'value': 5e-06}, {'name': 'JSHeapUsedSize', 'value': 12095224}] |
| /privacy/ | 390 |  | 16.70/16.70/16.70/16.80/16.80 | 0 | [{'name': 'Nodes', 'value': 1186}, {'name': 'LayoutCount', 'value': 0}, {'name': 'RecalcStyleCount', 'value': 0}, {'name': 'TaskDuration', 'value': 4e-06}, {'name': 'JSHeapUsedSize', 'value': 13345528}] |
| /shipping/ | 390 |  | 16.70/16.70/16.70/16.70/16.80 | 0 | [{'name': 'Nodes', 'value': 905}, {'name': 'LayoutCount', 'value': 0}, {'name': 'RecalcStyleCount', 'value': 0}, {'name': 'TaskDuration', 'value': 5e-06}, {'name': 'JSHeapUsedSize', 'value': 11699528}] |
| /refunds/ | 390 |  | 16.70/16.70/16.70/16.80/16.80 | 0 | [{'name': 'Nodes', 'value': 1027}, {'name': 'LayoutCount', 'value': 0}, {'name': 'RecalcStyleCount', 'value': 0}, {'name': 'TaskDuration', 'value': 5e-06}, {'name': 'JSHeapUsedSize', 'value': 11681176}] |
| /terms/ | 390 |  | 16.70/16.70/16.70/16.80/16.80 | 0 | [{'name': 'Nodes', 'value': 1080}, {'name': 'LayoutCount', 'value': 0}, {'name': 'RecalcStyleCount', 'value': 0}, {'name': 'TaskDuration', 'value': 4e-06}, {'name': 'JSHeapUsedSize', 'value': 13281284}] |

Action samples include automation overhead and two frame callbacks; they are not exact input delay or animation completion times. Event Timing input/processing/presentation entries are preserved in each page record. All scroll samples are finite headless browser observations; no high-refresh physical display is certified.

## Requirement matrices

- [Per-screen 25-category records](performance-results/screen-verification.csv): target, actual, method, browser, viewport, evidence, problem/fix/retest and strict status.
- [481 individually tracked specification statements](performance-results/requirement-verification.csv): statements without full supporting coverage remain NOT TESTED.

Physical iPhone/Android, actual Safari/Edge, embedded browsers, screen readers, browser zoom and production field/alert validation: **BLOCKED** or **NOT TESTED** as identified in the matrix.
