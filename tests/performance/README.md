# Browser verification

Build with `npm run build`, run `npm run preview`, and install browsers with `npx playwright install chrome firefox webkit`. All scripts target loopback addresses and use fresh profiles. `AUDIT_URL` defaults to `http://127.0.0.1:5175`.

- `audit.mjs`: 12 routes at desktop and mobile sizes, 50 page/interaction screenshots, accessibility checks, browser errors and lab timing samples.
- `regression.mjs`: browser history, catalogue filters, nested keyboard dismissal, stable card nodes, studio drag/autosave/undo, and repeated-dialog memory checks across Chromium, Firefox and WebKit.
- `../migration/navigation.mjs`: client navigation without replacing the document, CSS isolation, draft restoration, editor tools and repeated route changes.
- `../migration/motion.mjs` (`npm run test:motion`): rapid tab changes, retained catalogue cards, keyboard focus, account history, editor canvas preservation, animation cancellation and normal/reduced-motion preferences in Chromium, Firefox and WebKit.
- `responsive.mjs`: 132 route/viewport checks, including touch-sized, tablet, landscape and ultrawide layouts.
- `http.mjs`: Next HTML compression, cache validation, security headers, direct routes, redirects and 404 behavior.
- `lighthouse.mjs`: explicit desktop/mobile lab profiles. `budgets.mjs` reports whether LCP, CLS and TBT targets pass; existing baseline failures are not waived by a migration. The local server speaks HTTP/1.1 (six queued connections in Lighthouse's simulation); production CDNs use multiplexed HTTP/2. Run `QUALITY_HTTP2=true npm run test:quality -- lighthouse` for the production-like transport. Each summary row records its `transport`.

To compare two captures from the same browser, viewport and rendering settings:

```sh
CATALOGUE_PATH=/e-invitations.html AUDIT_URL=http://127.0.0.1:5184 AUDIT_PHASE=next-baseline node tests/performance/audit.mjs
AUDIT_URL=http://127.0.0.1:5175 AUDIT_PHASE=next-migrated node tests/performance/audit.mjs
BASELINE_PHASE=next-baseline AUDIT_PHASE=next-migrated node tests/performance/compare.mjs
```

The baseline server must serve the preserved pre-migration build. Comparisons use zero pixel tolerance and report missing images and dimension changes. Raw results and diffs are written to `performance-results/`, which is intentionally ignored by Git.

WebKit automation is not a physical iPhone or Safari certification. Lab results are not production field metrics. Check [migration verification](../../docs/migration.md) for the actual results and known baseline limitations.
