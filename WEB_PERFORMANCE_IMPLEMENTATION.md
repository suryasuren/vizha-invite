# Performance implementation

The implementation preserves layout CSS, typography, dimensions, content, workflows and existing assets' decoded pixels. Runtime fixes are covered by named regressions; complete performance sign-off remains blocked.

| Area | Files | Implementation and reason | Impact and limit |
| --- | --- | --- | --- |
| Resource waits | assets/network.js; account/account.js; assets/studio.js; assets/studio-artwork.js; assets/studio-export.js | Shared in-flight GET deduplication; abort after 15 seconds, including body decoding; clear timer/map in finally; existing error/retry UI retained | Prevents permanently waiting controls. Failed requests can be retried; no stale persistent cache or unsafe automatic mutations |
| Dropdown updates | assets/select-enhance.js | Enhance only added subtrees; pointer hover no longer scrolls the option on every movement | Less traversal/layout work; keyboard option scrolling remains |
| Catalogue/featured rail | app.js | Skip unchanged markup, reuse Intl.NumberFormat and WeakMap search text; rank lookup uses a Map; search work coalesces per frame; first catalogue image is eager/high priority in static and dynamic markup (renderer updated) | Preserves image nodes and focus on redundant updates; no virtualization required for 33 items |
| Rail scroll | app.js | Read scroll/slide geometry together before button/live-region writes | Avoids read/write interleaving; existing scroll physics retained |
| Navigation | app.js | Save filter/theme/search/sort in current history entry when rendering; restore on reload; retain native document/history behavior | Tested catalogue tab refresh/back/forward; no SPA rewrite |
| Nested Escape | app.js | Outer dialog handler yields Escape to an open enhanced select | Listbox closes first and focus returns to its trigger |
| Studio drag | assets/studio.js | Coalesce pointer positions to requestAnimationFrame; flush the last pending position on pointerup/cancel | Same document coordinates, undo and autosave; verified final movement and undo |
| Studio artwork | assets/studio.js | Resolve hidden seed artwork from origin | Removes two failing requests without changing visible editor pixels |
| Export retention | assets/studio-export.js | Bound embedded-resource cache to 48 entries | Limits long-session retention; large single exports still depend on device memory |
| Raster delivery | assets/vizha-p7-emblem.png; assets/catalogue-lotus.png | Lossless PNG optimization at original dimensions; WebP conversion rejected after pixel comparison | Same source imagery; no resampling, cropping or palette changes; screenshots verify browser output |
| Static delivery | scripts/production-assets.mjs; scripts/build.mjs; scripts/serve.mjs | Brotli/gzip at build time, conditional ETags, revalidation for unhashed URLs, HEAD and method handling, security headers | Production preview uses compressed resources; actual CDN must support equivalent delivery. _headers is emitted for compatible hosts |
| Monitoring | assets/performance.js; assets/vendor/web-vitals.js; route HTML | Official Web Vitals 6.2.3 on every rendered route; bounded 100 local diagnostic samples; aggregated long tasks; finite on-demand frame samples | No analytics transmission by default. Same-origin collector may be configured explicitly. No field data is claimed |
| Verification | tests/performance/*; package.json; package-lock.json; .gitignore | Pinned Playwright, axe-core, Lighthouse and exact pixel comparison; source inventory, HTTP, responsive, stability tests and report generator | Test dependencies are excluded from dist. Screenshots/evidence remain local ignored artifacts |

`/printing/` retains its existing redirect without loading extra scripts. Other route HTML loads the network helper before dependent deferred scripts and the performance module separately. No form values, invitation wording, coordinates, email, search terms, query strings or local storage contents are collected by monitoring. Documented accessibility defects requiring visual changes remain unresolved.

Production preview: `npm run build`, `PORT=5175 npm run preview`; restart after rebuilding. Deploy only `dist/`. Precompressed files require host negotiation (the included preview supports it); uploading `.br` alone does not enable compression. Unhashed resources revalidate rather than using unsafe permanent caching.

To connect monitoring, configure `<meta name="vizha-performance-endpoint" content="/your-owned-endpoint">` and deploy a same-origin collector before enabling it. Aggregate latest metric IDs per navigation/device class over real visits, calculate P50/P75/P90/P95 and alert on LCP >2500 ms, INP >200 ms, CLS >0.1. A collector, retention policy, dashboard and live alerts are **BLOCKED** pending production infrastructure. `window.VizhaPerformance.snapshot()` is available locally; `sampleFrames()` runs only on demand for at most five seconds.

Official references: [Web Vitals](https://web.dev/articles/vitals), [WCAG 2.2](https://www.w3.org/TR/WCAG22/). The local measurements are not a substitute for field P75 or manual accessibility review.

## Changed and added repository files

- `.github/workflows/performance.yml`
- `.gitignore`
- `README.md`
- `WEB_PERFORMANCE_AUDIT.md`
- `WEB_PERFORMANCE_IMPLEMENTATION.md`
- `WEB_PERFORMANCE_TEST_RESULTS.md`
- `WEB_PRODUCTION_STABILITY_REPORT.md`
- `WEB_REMAINING_ISSUES.md`
- `WEB_SCREEN_COMPONENT_INVENTORY.md`
- `WEB_UI_REGRESSION_REPORT.md`
- `about/index.html`
- `account/account.js`
- `account/index.html`
- `app.js`
- `assets/catalogue-lotus.png`
- `assets/network.js`
- `assets/performance.js`
- `assets/select-enhance.js`
- `assets/studio-artwork.js`
- `assets/studio-export.js`
- `assets/studio.js`
- `assets/vendor/README.md`
- `assets/vendor/web-vitals.LICENSE`
- `assets/vendor/web-vitals.js`
- `assets/vizha-p7-emblem.png`
- `e-invitations.html`
- `help/index.html`
- `index.html`
- `login/index.html`
- `package-lock.json`
- `package.json`
- `privacy/index.html`
- `refunds/index.html`
- `scripts/build.mjs`
- `scripts/production-assets.mjs`
- `scripts/render-homepage-data.py`
- `scripts/serve.mjs`
- `shipping/index.html`
- `studio/index.html`
- `terms/index.html`
- `tests/performance/README.md`
- `tests/performance/audit.mjs`
- `tests/performance/baseline-findings.mjs`
- `tests/performance/budgets.mjs`
- `tests/performance/compare.mjs`
- `tests/performance/http.mjs`
- `tests/performance/inventory.py`
- `tests/performance/lighthouse.mjs`
- `tests/performance/regression.mjs`
- `tests/performance/render-benchmark.mjs`
- `tests/performance/reports.py`
- `tests/performance/requirements.json`
- `tests/performance/responsive.mjs`

Generated binary evidence and dist are ignored; report paths above refer to retained local artifacts. Hosted CI execution remains NOT TESTED.
