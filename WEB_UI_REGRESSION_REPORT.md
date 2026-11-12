# UI regression report

**Recorded UI states: PASS.** All 50 baseline/optimized images are pixel-identical. Full release acceptance remains blocked by separate performance/environment findings.

## Method

Original production build captured before runtime edits. Identical 1440×900 and 390×844 viewports, DPR 1, reduced motion and Chrome software rendering. Initial metrics are recorded before screenshot preparation. Before every screenshot, all images decode and fonts settle. Full-page PNGs compare at zero tolerance including antialiasing. No visual mask or accepted pixel threshold is used. WebP variants were rejected because the browser produced different pixels despite identical decoded source RGBA; the final application retains PNG.

50 PASS, 0 FAIL, 0 NOT TESTED, 0 BLOCKED

| State | Result | Changed pixels | Total pixels | Evidence |
| --- | --- | --- | --- | --- |
| _-1440-initial.png | PASS | 0 | 5165280 | [before](performance-results/baseline/_-1440-initial.png) / [after](performance-results/optimized/_-1440-initial.png) |
| _-1440-search.png | PASS | 0 | 5165280 | [before](performance-results/baseline/_-1440-search.png) / [after](performance-results/optimized/_-1440-search.png) |
| _-1440-preview.png | PASS | 0 | 5165280 | [before](performance-results/baseline/_-1440-preview.png) / [after](performance-results/optimized/_-1440-preview.png) |
| _e-invitations-1440-initial.png | PASS | 0 | 5611680 | [before](performance-results/baseline/_e-invitations-1440-initial.png) / [after](performance-results/optimized/_e-invitations-1440-initial.png) |
| _e-invitations-1440-search.png | PASS | 0 | 5611680 | [before](performance-results/baseline/_e-invitations-1440-search.png) / [after](performance-results/optimized/_e-invitations-1440-search.png) |
| _e-invitations-1440-preview.png | PASS | 0 | 5611680 | [before](performance-results/baseline/_e-invitations-1440-preview.png) / [after](performance-results/optimized/_e-invitations-1440-preview.png) |
| _e-invitations-1440-filtered.png | PASS | 0 | 2113920 | [before](performance-results/baseline/_e-invitations-1440-filtered.png) / [after](performance-results/optimized/_e-invitations-1440-filtered.png) |
| _login_-1440-initial.png | PASS | 0 | 1296000 | [before](performance-results/baseline/_login_-1440-initial.png) / [after](performance-results/optimized/_login_-1440-initial.png) |
| _login_-1440-create.png | PASS | 0 | 1306080 | [before](performance-results/baseline/_login_-1440-create.png) / [after](performance-results/optimized/_login_-1440-create.png) |
| _login_-1440-code.png | PASS | 0 | 1464480 | [before](performance-results/baseline/_login_-1440-code.png) / [after](performance-results/optimized/_login_-1440-code.png) |
| _login_-1440-complete.png | PASS | 0 | 1296000 | [before](performance-results/baseline/_login_-1440-complete.png) / [after](performance-results/optimized/_login_-1440-complete.png) |
| _account_-1440-initial.png | PASS | 0 | 1994400 | [before](performance-results/baseline/_account_-1440-initial.png) / [after](performance-results/optimized/_account_-1440-initial.png) |
| _account_-1440-saved.png | PASS | 0 | 1296000 | [before](performance-results/baseline/_account_-1440-saved.png) / [after](performance-results/optimized/_account_-1440-saved.png) |
| _account_-1440-invitations.png | PASS | 0 | 1431360 | [before](performance-results/baseline/_account_-1440-invitations.png) / [after](performance-results/optimized/_account_-1440-invitations.png) |
| _account_-1440-orders.png | PASS | 0 | 1356480 | [before](performance-results/baseline/_account_-1440-orders.png) / [after](performance-results/optimized/_account_-1440-orders.png) |
| _account_-1440-settings.png | PASS | 0 | 1582560 | [before](performance-results/baseline/_account_-1440-settings.png) / [after](performance-results/optimized/_account_-1440-settings.png) |
| _studio_-1440-initial.png | PASS | 0 | 1297440 | [before](performance-results/baseline/_studio_-1440-initial.png) / [after](performance-results/optimized/_studio_-1440-initial.png) |
| _studio_-1440-preview.png | PASS | 0 | 1297440 | [before](performance-results/baseline/_studio_-1440-preview.png) / [after](performance-results/optimized/_studio_-1440-preview.png) |
| _help_-1440-initial.png | PASS | 0 | 3175200 | [before](performance-results/baseline/_help_-1440-initial.png) / [after](performance-results/optimized/_help_-1440-initial.png) |
| _about_-1440-initial.png | PASS | 0 | 2386080 | [before](performance-results/baseline/_about_-1440-initial.png) / [after](performance-results/optimized/_about_-1440-initial.png) |
| _printing_-1440-initial.png | PASS | 0 | 3222720 | [before](performance-results/baseline/_printing_-1440-initial.png) / [after](performance-results/optimized/_printing_-1440-initial.png) |
| _privacy_-1440-initial.png | PASS | 0 | 8363520 | [before](performance-results/baseline/_privacy_-1440-initial.png) / [after](performance-results/optimized/_privacy_-1440-initial.png) |
| _shipping_-1440-initial.png | PASS | 0 | 3222720 | [before](performance-results/baseline/_shipping_-1440-initial.png) / [after](performance-results/optimized/_shipping_-1440-initial.png) |
| _refunds_-1440-initial.png | PASS | 0 | 3195360 | [before](performance-results/baseline/_refunds_-1440-initial.png) / [after](performance-results/optimized/_refunds_-1440-initial.png) |
| _terms_-1440-initial.png | PASS | 0 | 3864960 | [before](performance-results/baseline/_terms_-1440-initial.png) / [after](performance-results/optimized/_terms_-1440-initial.png) |
| _-390-initial.png | PASS | 0 | 2466360 | [before](performance-results/baseline/_-390-initial.png) / [after](performance-results/optimized/_-390-initial.png) |
| _-390-search.png | PASS | 0 | 2466360 | [before](performance-results/baseline/_-390-search.png) / [after](performance-results/optimized/_-390-search.png) |
| _-390-preview.png | PASS | 0 | 2466360 | [before](performance-results/baseline/_-390-preview.png) / [after](performance-results/optimized/_-390-preview.png) |
| _e-invitations-390-initial.png | PASS | 0 | 8343270 | [before](performance-results/baseline/_e-invitations-390-initial.png) / [after](performance-results/optimized/_e-invitations-390-initial.png) |
| _e-invitations-390-search.png | PASS | 0 | 8343270 | [before](performance-results/baseline/_e-invitations-390-search.png) / [after](performance-results/optimized/_e-invitations-390-search.png) |
| _e-invitations-390-preview.png | PASS | 0 | 8343270 | [before](performance-results/baseline/_e-invitations-390-preview.png) / [after](performance-results/optimized/_e-invitations-390-preview.png) |
| _e-invitations-390-filtered.png | PASS | 0 | 1311570 | [before](performance-results/baseline/_e-invitations-390-filtered.png) / [after](performance-results/optimized/_e-invitations-390-filtered.png) |
| _login_-390-initial.png | PASS | 0 | 369720 | [before](performance-results/baseline/_login_-390-initial.png) / [after](performance-results/optimized/_login_-390-initial.png) |
| _login_-390-create.png | PASS | 0 | 386880 | [before](performance-results/baseline/_login_-390-create.png) / [after](performance-results/optimized/_login_-390-create.png) |
| _login_-390-code.png | PASS | 0 | 430170 | [before](performance-results/baseline/_login_-390-code.png) / [after](performance-results/optimized/_login_-390-code.png) |
| _login_-390-complete.png | PASS | 0 | 378690 | [before](performance-results/baseline/_login_-390-complete.png) / [after](performance-results/optimized/_login_-390-complete.png) |
| _account_-390-initial.png | PASS | 0 | 680550 | [before](performance-results/baseline/_account_-390-initial.png) / [after](performance-results/optimized/_account_-390-initial.png) |
| _account_-390-saved.png | PASS | 0 | 349050 | [before](performance-results/baseline/_account_-390-saved.png) / [after](performance-results/optimized/_account_-390-saved.png) |
| _account_-390-invitations.png | PASS | 0 | 482040 | [before](performance-results/baseline/_account_-390-invitations.png) / [after](performance-results/optimized/_account_-390-invitations.png) |
| _account_-390-orders.png | PASS | 0 | 447330 | [before](performance-results/baseline/_account_-390-orders.png) / [after](performance-results/optimized/_account_-390-orders.png) |
| _account_-390-settings.png | PASS | 0 | 518700 | [before](performance-results/baseline/_account_-390-settings.png) / [after](performance-results/optimized/_account_-390-settings.png) |
| _studio_-390-initial.png | PASS | 0 | 331500 | [before](performance-results/baseline/_studio_-390-initial.png) / [after](performance-results/optimized/_studio_-390-initial.png) |
| _studio_-390-preview.png | PASS | 0 | 331500 | [before](performance-results/baseline/_studio_-390-preview.png) / [after](performance-results/optimized/_studio_-390-preview.png) |
| _help_-390-initial.png | PASS | 0 | 1359150 | [before](performance-results/baseline/_help_-390-initial.png) / [after](performance-results/optimized/_help_-390-initial.png) |
| _about_-390-initial.png | PASS | 0 | 910650 | [before](performance-results/baseline/_about_-390-initial.png) / [after](performance-results/optimized/_about_-390-initial.png) |
| _printing_-390-initial.png | PASS | 0 | 1149330 | [before](performance-results/baseline/_printing_-390-initial.png) / [after](performance-results/optimized/_printing_-390-initial.png) |
| _privacy_-390-initial.png | PASS | 0 | 4042350 | [before](performance-results/baseline/_privacy_-390-initial.png) / [after](performance-results/optimized/_privacy_-390-initial.png) |
| _shipping_-390-initial.png | PASS | 0 | 1149330 | [before](performance-results/baseline/_shipping_-390-initial.png) / [after](performance-results/optimized/_shipping_-390-initial.png) |
| _refunds_-390-initial.png | PASS | 0 | 1326390 | [before](performance-results/baseline/_refunds_-390-initial.png) / [after](performance-results/optimized/_refunds_-390-initial.png) |
| _terms_-390-initial.png | PASS | 0 | 1576380 | [before](performance-results/baseline/_terms_-390-initial.png) / [after](performance-results/optimized/_terms_-390-initial.png) |

Original versus optimized layout boxes (header/main/footer/h1/dialog) are stored in each route JSON. PNG re-encoding uses identical original dimensions and decoded RGBA; typography/layout/color/spacing styles were not changed. A prior unsynchronized capture differed at lazy images and image rasterization; the final capture waits for decoded assets on both builds. Any remaining exact-pixel differences remain FAIL, not silently waived.

Only the recorded states are covered. Arbitrary editor compositions, all six-language/template combinations, normal-motion frames and physical-device screenshots remain NOT TESTED.
