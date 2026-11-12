# Production stability report

Evidence is from local production builds and disposable browser profiles. PASS is limited to the named test and its recorded conditions. FAIL means the stated check failed. NOT TESTED means no verification. BLOCKED means the stated environment or service is unavailable. **Overall release sign-off: BLOCKED.** Physical devices and field P75 data are unavailable; remaining failures are listed separately.

## Runtime and navigation

| Route | Width | Uncaught exceptions | HTTP failures | Status |
| --- | --- | --- | --- | --- |
| / | 1440 | [] | [] | PASS |
| /e-invitations.html | 1440 | [] | [] | PASS |
| /login/ | 1440 | [] | [] | PASS |
| /account/ | 1440 | [] | [] | PASS |
| /studio/?design=1101&language=ta | 1440 | [] | [] | PASS |
| /help/ | 1440 | [] | [] | PASS |
| /about/ | 1440 | [] | [] | PASS |
| /printing/ | 1440 | [] | [] | PASS |
| /privacy/ | 1440 | [] | [] | PASS |
| /shipping/ | 1440 | [] | [] | PASS |
| /refunds/ | 1440 | [] | [] | PASS |
| /terms/ | 1440 | [] | [] | PASS |
| / | 390 | [] | [] | PASS |
| /e-invitations.html | 390 | [] | [] | PASS |
| /login/ | 390 | [] | [] | PASS |
| /account/ | 390 | [] | [] | PASS |
| /studio/?design=1101&language=ta | 390 | [] | [] | PASS |
| /help/ | 390 | [] | [] | PASS |
| /about/ | 390 | [] | [] | PASS |
| /printing/ | 390 | [] | [] | PASS |
| /privacy/ | 390 | [] | [] | PASS |
| /shipping/ | 390 | [] | [] | PASS |
| /refunds/ | 390 | [] | [] | PASS |
| /terms/ | 390 | [] | [] | PASS |

## Evidence

Browser history, nested dialog Escape, final drag coordinates/undo, network timeout/retry, 100 search dialog cycles and HTTP concurrency are recorded in `regression.json` and `http.json`. Memory values are post-GC heap/DOM counters for a finite session; they do not prove multi-hour memory stability. The baseline studio seed requested `/studio/assets/...` twice and returned 404; normalization removes those requests.

## Security

The production preview and emitted `_headers` specify nosniff, frame denial, referrer policy and CSP. Scripts load from self; objects and framing are denied. Existing inline styles require style-src unsafe-inline. Tests execute the application with CSP enabled. The static application has no authenticated cookies, server mutation endpoint or payment session; backend CSRF/rate limiting are outside the implemented system. Input/import validation and SVG sanitization have existing automated tests; this is not a penetration-test certification.

Pinned dependency audit evidence: `performance-results/dependency-audit.json`. Vendored QR libraries have their existing provenance in assets/vendor/README.md; npm audit does not inspect vendored source. HTTPS, HSTS, CDN policy, server-side sessions and production error handling cannot be certified from a loopback preview. Do not deploy the development server as an internet-facing backend.

## Monitoring deployment

Official Web Vitals and local error/long-task counters are implemented. No existing monitoring service or production collector was found. No outgoing telemetry is sent by default. Configure a same-origin collector and verify ingestion/retention, per-device percentiles and alert delivery before calling monitoring operational. PerformanceObserver support varies by browser and unsupported observations are skipped without breaking the page.
