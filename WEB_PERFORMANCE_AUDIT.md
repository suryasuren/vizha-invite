# Web performance audit

Evidence is from local production builds and disposable browser profiles. PASS is limited to the named test and its recorded conditions. FAIL means the stated check failed. NOT TESTED means no verification. BLOCKED means the stated environment or service is unavailable. **Overall release sign-off: BLOCKED.** Physical devices and field P75 data are unavailable; remaining failures are listed separately.

## Architecture and inventory

Vanilla HTML/CSS/JavaScript; no React/Vue/Angular, bundler, API server or database. Node static copy build and loopback preview server. Catalogue: **33 current products**, six preview languages. Native document navigation, native dialogs, localStorage drafts/preferences, IndexedDB project/upload library. Editor uses keyed DOM patching, bounded undo history and debounced autosave. Existing tests use a sibling CDP helper; the new tests use pinned Playwright, axe-core, PNG comparison and Lighthouse.

| Route | Source | Components | Controls | Widths | Smoke status |
| --- | --- | --- | --- | --- | --- |
| / | index.html | 21 | 68 | 1440, 390 | PASS/PASS |
| /e-invitations.html | e-invitations.html | 19 | 151 | 1440, 390 | PASS/PASS |
| /login/ | login/index.html | 12 | 14 | 1440, 390 | PASS/PASS |
| /account/ | account/index.html | 14 | 33 | 1440, 390 | PASS/PASS |
| /studio/ | studio/index.html | 14 | 32 | 1440, 390 | PASS/PASS |
| /help/ | help/index.html | 24 | 39 | 1440, 390 | PASS/PASS |
| /about/ | about/index.html | 19 | 39 | 1440, 390 | PASS/PASS |
| /printing/ | printing/index.html | 0 | 1 | 1440, 390 | PASS/PASS |
| /privacy/ | privacy/index.html | 30 | 40 | 1440, 390 | PASS/PASS |
| /shipping/ | shipping/index.html | 25 | 38 | 1440, 390 | PASS/PASS |
| /refunds/ | refunds/index.html | 34 | 38 | 1440, 390 | PASS/PASS |
| /terms/ | terms/index.html | 36 | 40 | 1440, 390 | PASS/PASS |

Complete component/element records: [inventory](WEB_SCREEN_COMPONENT_INVENTORY.md), `performance-results/source-inventory.json`. The README and three legacy suites still assume retired catalogue products.

## Bottlenecks and prioritization

| Priority | Finding | Evidence | Action |
| --- | --- | --- | --- |
| High | Oversized raster assets and render-blocking stylesheet transfers | Baseline Lighthouse network/insight reports; emblem 1,366,599 bytes at a small display size | Lossless re-encoding, compressed text assets; responsive downsampling remains constrained by exact visual parity |
| High | Editor seed artwork requested relative to /studio/ | Two 404s per baseline studio opening | Resolve the existing artwork URL from the origin |
| High | Unbounded waits on account/editor/artwork/export fetches | Failure path inspection plus timeout regression tests | 15-second whole-response timeout and in-flight deduplication |
| Medium | Dropdown observer rescanned entire document for all mutations | select-enhance.js original observer; dynamic page churn | Scan only added subtrees |
| Medium | Unchanged catalogue/rail redraw replaces every image and control | Retained-node test with 20 language updates | Skip identical markup; reuse currency formatter/search strings |
| Medium | Pointermove writes on each event and interleaved scroll layout reads | Editor and rail event handlers | Coalesce drag work per animation frame and flush final movement; batch rail reads |
| Medium | Catalogue filter lost on refresh/history | Cross-browser regression before fix | Save history-entry state when filter results update |
| Medium | Export image/font data retained indefinitely | Export cache inspection | Cap cached entries at 48 |
| High | Physical devices, production traffic and monitoring collector unavailable | No deployed URL, collector or physical devices supplied | BLOCKED; no production release certification |

## Startup observations (milliseconds)

| Route | Width | Baseline LCP | Optimized LCP | FCP | TTFB | CLS | Route smoke |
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

These are single local observations, not field percentiles. Browser: 157.0.8103.52. Exact configuration, long tasks, events, heap and frame samples are in the JSON evidence. Screenshots use reduced motion; normal-motion hardware refresh testing is NOT TESTED.

## Phase tracker

| Phase | Verification status | Evidence / remaining work |
| --- | --- | --- |
| Repository inspection | PASS | 12 routes, 24 referenced scripts, 533 static controls inventoried |
| Baseline | PASS | Original build retained; desktop/mobile captures and Lighthouse runs |
| Measured audit | PASS | Network, rendering, errors, accessibility and layout findings recorded |
| Implementation acceptance | FAIL | Verified improvements landed; global LCP/CLS and other targets remain unmet |
| Automated verification | FAIL | 50 exact visual matches and named passing tests; documented responsive, accessibility and obsolete-suite failures remain |
| Physical-device verification | BLOCKED | No physical-device target available |
| Release regression sign-off | FAIL | See WEB_REMAINING_ISSUES.md |
