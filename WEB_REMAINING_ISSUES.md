# Remaining issues and verification limits

**Release acceptance is not achieved.** The implemented changes and passing checks do not constitute complete-application sign-off.

| Status | Issue/root cause | Impact | Next step |
| --- | --- | --- | --- |
| BLOCKED | No physical iPhone/Android devices, high-refresh displays or embedded-browser targets were provided | Cannot verify real touch, refresh-rate distribution, low-memory or battery behavior | Run the documented journeys on actual devices; retain traces and browser/device versions |
| BLOCKED | No production URL, real traffic or monitoring collector | No field P50/P75/P90/P95, real TTFB/API P95/P99, HTTPS/CDN or alert verification | Deploy behind the intended host; connect collector and evaluate real visits by device class |
| FAIL | Measured Lighthouse LCP/CLS exceed acceptance thresholds; large existing raster transfers and asynchronous editor startup remain | Slow-network rendering and studio layout stability remain release gates | Use saved Lighthouse diagnostics; obtain approval for any image downsampling or visual stability changes that cannot preserve exact output |
| FAIL | Legacy suites reference retired vector design 2001; current catalogue contains 33 designs. Separate hero suite expects retired markup | Three studio suites and the hero check cannot finish their original workflows | Migrate fixtures to test-only vector data or approve updated scope; do not reintroduce removed products merely to satisfy tests |
| FAIL | Existing 320px studio overflow / responsive failures shown in the matrix | Small-screen content can overflow | Review affected controls and approve a responsive geometry fix if it changes the baseline |
| FAIL | Existing contrast and touch-target findings in axe results | WCAG 2.2 AA sign-off remains unmet | Approve contrast/target-size visual changes; add screen-reader/manual keyboard verification |
| NOT TESTED | All combinations of 33 templates × six languages × every editor tool/state are not exhaustively exercised | Unverified compositions and interactions remain | Expand named cases using the complete control/requirement inventory |
| NOT TESTED | Multi-hour sessions, real backend load, browser zoom, Edge and actual Safari are not verified | Headless Chrome/Firefox/WebKit do not prove every target | Run target-specific environments and longer workloads |
| BLOCKED | Authentication, verification delivery, checkout, cloud sync and payment are existing UI demonstrations | Cannot validate nonexistent production business endpoints | Separate backend implementation project; preserve current demo boundaries |

## Baseline confirmation

`performance-results/baseline-findings.json` confirms the 371px document width at a 320px viewport and missing design 2001 on the unchanged original build. `performance-results/asset-preservation.json` records identical decoded image pixels and all 16 stylesheet files unchanged. The final 50 screenshot pairs are pixel-identical; visual regression is not an outstanding failure.


## Failed responsive records

| Browser | Route | Viewport | Actual |
| --- | --- | --- | --- |
| chromium | /studio/?design=1101&language=ta | 320×740 | {'scrollWidth': 371, 'innerWidth': 320, 'brokenImages': []} |

## Failed existing suites

| Suite | Evidence |
| --- | --- |
| verify | ui-checks/studio/logs/verify.log |
| advanced-verify | ui-checks/studio/logs/advanced-verify.log |
| creative-verify | ui-checks/studio/logs/creative-verify.log |

Do not mark missing monitoring, untested requirements or unavailable physical devices PASS. The specification matrix deliberately retains NOT TESTED for broad universal claims that finite tests cannot establish.
