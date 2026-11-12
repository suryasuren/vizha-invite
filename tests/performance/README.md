# Performance verification

Run from `vizha-premium/` with Node 22+ (the existing studio CDP helper needs the built-in WebSocket), Python 3 and Chrome. Install pinned tools with `npm ci`; install optional comparison engines with `npx playwright install firefox webkit`.

1. Build the original source and copy `dist/` to a separate directory **before editing runtime files**. Serve that directory on loopback port 5174. This session's immutable baseline is `/private/tmp/vizha-performance-baseline`.
2. `AUDIT_PHASE=baseline AUDIT_URL=http://127.0.0.1:5174 npm run test:performance` records original screenshots, accessibility results, controls, startup timings, input events and finite frame samples.
3. `npm run build`, then `PORT=5175 npm run preview`. Restart the preview server after rebuilding because it loads cache validators at startup.
4. `npm run test:performance`, `npm run test:performance:visual`, `npm run test:performance:regression`, `node tests/performance/responsive.mjs`, `node tests/performance/http.mjs`.
5. `STUDIO_URL=http://127.0.0.1:5175 npm test` runs the existing 15 studio suites. These currently contain retired design 2001 fixtures; inspect the result report rather than assuming a passing process.
6. `AUDIT_PHASE=baseline AUDIT_URL=http://127.0.0.1:5174 npm run test:lighthouse` and `npm run test:lighthouse`. Run these without other browser workloads. The exact Lighthouse throttling and viewport configuration is saved with each measurement; desktop viewport alone does not imply unthrottled desktop hardware.
7. `python3 tests/performance/inventory.py` and `python3 tests/performance/reports.py` regenerate source inventories and the seven reports from evidence.

Evidence is saved under `performance-results/` (ignored binary artifacts). Keep that directory with the seven Markdown reports when sharing the audit. Tests only use disposable profiles and loopback servers. No customer draft, login, email, payment or live application data is used.

Screenshot checks wait for fonts and decode all images for both builds before capture, with identical viewport, DPR, reduced motion and software rendering. This affects screenshot preparation only; startup metrics are captured first. Exact pixel differences fail the visual gate. Do not approve a differing screenshot without investigation. Action-to-two-frame timings include browser automation overhead; the Event Timing entries are recorded separately and are not field P75 INP. Frame samples use native wheel input and record interval distributions, not physical-display refresh performance.

The responsive suite checks document overflow, image failures and uncaught errors at 320, 390, 430 (DPR 2), 768, 844 landscape, 1024, 1440, 1920 and 2560 widths across its matrix. It does not prove all control geometry or physical-device behavior. WebKit automation is not iPhone Safari verification.

The GitHub Actions workflow runs the production browser audit and Lighthouse budget gate, then uploads evidence. It has been authored locally; hosted CI execution is NOT TESTED until the branch runs on GitHub. Known LCP/CLS and narrow-viewport failures deliberately keep acceptance gates failing. `node tests/performance/budgets.mjs` fails on LCP >2500 ms, CLS >0.1 or TBT >200 ms; it does not substitute a performance score for these budgets.
