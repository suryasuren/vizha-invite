# Next.js migration verification

Verified locally on 13 November 2026 against the preserved pre-migration static build. The application now uses Next.js 16.4.6, React 19.3.1 and the App Router. This is a frontend migration: account/login demonstrations and browser-local drafts retain their existing boundaries.

## Delivered behavior

All original pages are Next routes under one shared root layout. Internal links use client navigation without replacing the browser document. The catalogue uses `/e-invitations/`; the legacy `/e-invitations.html` address permanently redirects there with query parameters preserved. Internal links, metadata and sitemap entries use the clean URL. `/printing/` redirects to `/shipping/`. Direct loading, refresh, query parameters and browser history are supported.

Shared React components provide the site shell, navigation, footer, icons and dialogs. Feature controllers preserve the existing editor and interactive behavior inside managed route lifecycles. Listeners, timers, observers, requests and temporary URLs are disposed when leaving a route. Studio drafts flush before navigation; failed storage writes retain a temporary recovery copy for route re-entry within the same browser document. This copy does not survive closing or refreshing the document.

Original HTML entry points, static-server scripts, duplicated runtime assets and obsolete implementation reports were removed. Useful source artwork and visual references remain under `design-assets/`. The three requested project standards remain unchanged. See [architecture](frontend.md) and [setup](../README.md).

## Verification results

| Check | Result |
| --- | --- |
| Production build, ESLint, strict TypeScript, formatting, diff whitespace | Passed |
| Network unit tests | 3/3 passed |
| Studio document, storage and QR tests | 59/59 passed |
| Client navigation journeys across Chromium, Firefox and WebKit | 18/18 passed |
| Interaction and resource-retention regressions | 14/14 passed |
| HTTP compression, cache validation, headers and routing | 2/2 passed |
| Route audit at desktop and mobile sizes | 24/24 passed; no page errors or missing resources |
| Original versus migrated screenshots | 50/50 passed; zero changed pixels |
| Deployed CSS, image and font preservation | 304 assets unchanged by SHA-256, including all 14 active stylesheets |
| Dependency audit | Zero reported vulnerabilities |
| Responsive diagnostics | 131/132 passed; inherited studio overflow described below |

Visual comparisons cover the original page and interaction states at 1440px and 390px widths in the same browser environment. They use zero pixel tolerance and no masks. One mobile preview capture initially differed by 49 antialiased border pixels; repeating the same journey on both builds produced an exact match. Both the earlier captures and repeat evidence were retained. Visual equality is demonstrated for these captures, not every possible browser and state. The final storage-failure safeguard changes navigation and recovery behavior, not markup or styles, and passed the browser journeys afterward.

Navigation tests include repeated previews, stylesheet isolation, filters and history, autosave before leaving the studio, editing/QR/undo, rapid route changes, and a simulated storage-quota failure with cancellation and route re-entry. The memory regression exercises 100 search-dialog cycles and checks retained DOM, listeners and heap. Automated WebKit coverage does not constitute testing on physical iPhones or Safari. Hosted CI was configured but was not run as part of this local verification.

## Preserved limitations

The requirement to preserve the approved design leaves existing layout and accessibility issues visible. At a 320px viewport, the studio has a 371px scroll width, matching the original. Axe still reports the original color-contrast categories on the home/catalogue pages and mobile help, and target-size issues in the studio. No new violation categories were observed; this is not a claim of full accessibility compliance.

Lighthouse measurements use the explicit mobile and desktop profiles in the test scripts. These are individual local lab runs, not field measurements or guarantees. Original and migrated results were captured under the same profiles:

| Profile / page | LCP original → Next (seconds) | CLS original → Next | Performance score original → Next |
| --- | --- | --- | --- |
| Mobile home | 19.289 → 9.545 | 0.0044 → 0.0000 | 72 → 75 |
| Mobile catalogue | 26.485 → 25.804 | 0.0713 → 0.0002 | 70 → 73 |
| Mobile studio | 8.563 → 6.290 | 0.1822 → 0.1819 | 63 → 69 |
| Desktop home | 4.566 → 1.335 | 0.0003 → 0.0003 | 78 → 97 |
| Desktop catalogue | 6.996 → 6.935 | 0.0450 → 0.0003 | 75 → 70 |
| Desktop studio | 1.574 → 1.224 | 0.1574 → 0.1545 | 88 → 91 |

The migrated build passes 12 of 18 LCP/CLS/TBT budget checks. All six TBT results are below 200ms. Mobile LCP on all three pages, desktop catalogue LCP, and studio CLS on both profiles still exceed their targets. Desktop catalogue's overall score decreased in this sample despite its slightly lower LCP. Images, typography and editor geometry were preserved rather than altered to improve these numbers. Responsive and Lighthouse CI steps explicitly report these inherited failures as diagnostics; the functional checks remain required.

## Evidence and reproduction

### Clean catalogue URL follow-up

The catalogue route was subsequently renamed to `/e-invitations/`, with a permanent redirect from `/e-invitations.html`. Catalogue artwork paths now resolve from the site root so previews, search results and saved designs work on the nested route. No styles, image files or visual markup were changed. The production build, lint, type and formatting checks passed; all 18 navigation journeys, 3 HTTP checks and 24 route audits passed again.

The follow-up visual run matched 48 of 50 captures exactly. A missing painted image in the initial catalogue capture did not reproduce: a fresh original-versus-Next capture matched exactly after image decoding. The desktop login capture differs by 21 pixels at the rounded edge of its unchanged submit button, including in the repeat capture; it is retained as a strict pixel-comparison difference. Raw captures and results remain in `performance-results/clean-urls/`, `clean-url-visual-comparison.json` and `clean-url-recheck/`. The original migration results above describe the earlier run.

### Tab and navigation motion follow-up

Short, cancellable fades now accompany changed tab content and route navigation. Catalogue cards retain their DOM/image elements across category changes, and account switches no longer force a scroll to the top. Control colors transition without changing the final design. Reduced-motion preferences disable the new motion. Details are in [architecture](frontend.md).

The production build, lint, TypeScript and formatting checks passed. Verification passed 36 motion journeys and 6 rapid-switch measurements across Chromium, Firefox and WebKit with normal and reduced motion, all 18 navigation journeys, all 14 interaction/memory regressions, and 24 route audits. A separate 390px touch check passed catalogue tabs, navigation dialogs, login tabs and horizontal-overflow checks. Browser automation is not physical-device certification.

Settled screenshots matched 49/50 of the earlier migration captures exactly. The remaining 21 login-button edge pixels are the same pre-existing difference recorded above: the current login image matches the clean-URL follow-up image exactly. No new settled-design differences were found. Evidence is in `performance-results/motion.json`, `motion-mobile.json`, `motion-visual-comparison.json` and `fluid-tabs/`.

Run the commands in [browser verification](../tests/performance/README.md) against a production preview. Local generated evidence is intentionally excluded from Git:

- `performance-results/next-navigation.json`, `regression.json`, `studio-domain.json`, and `http.json` contain functional results.
- `performance-results/next-baseline/` and `next-migrated/` contain route captures, accessibility findings and Lighthouse reports.
- `performance-results/visual-comparison.json` and `preview-recheck/` contain visual comparison and repeat evidence.
- `performance-results/next-asset-preservation.json` and `next-dependency-audit.json` contain asset and dependency checks.
- `performance-results/responsive.json` and `budgets.json` retain diagnostic failures.

The pre-migration build used for this comparison is a local temporary baseline at `/private/tmp/vizha-next-baseline`; reproducing the original comparison elsewhere requires that preserved build or a checkout of the pre-migration source. Normal regression tests require only the current project.
