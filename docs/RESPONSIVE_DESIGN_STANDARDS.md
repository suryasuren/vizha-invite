# Responsive design standards

Applies to every customer and admin surface, modal, editor tool, loading/error state and download/checkout flow. Preserve the approved visual identity while adapting to usable viewport space, input method, zoom and content density.

## Coverage matrix

| Context                            | Checks                                                                                                          |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Compact/normal/large phones        | 320/390px and intermediate/wider sizes, portrait/landscape, touch and software keyboard                         |
| Tablets                            | 768px and intermediate widths, both orientations, touch and optional keyboard                                   |
| Laptops/desktops                   | 1280/1440/1920px, mouse/keyboard, browser zoom and dense content                                                |
| 2K/4K/ultrawide and large displays | Readable content widths, navigation distance, image resolution and sensible density; avoid unlimited stretching |
| TV/remote scenarios if supported   | Explicit viewing-distance and input/remote focus acceptance; pixel width alone is insufficient                  |

These are coverage requirements, not a claim that all physical devices have been tested. Document the actual browser/device/DPR/viewport matrix and unsupported scenarios for each release.

## Surface behavior

- **Storefront/catalogue:** preserve reading order, navigation and product aspect ratios. Reflow grids and filters; avoid horizontal page overflow or unreadable miniature controls.
- **Quick personalization:** keep artwork and editable wording understandable, retain IME/input focus, and keep save/back/close reachable when the keyboard is open.
- **Studio:** adapt tools, inspectors, canvas and page navigation without losing selection, document scale or editing capability. Separate intentional canvas pan/zoom from accidental page scrolling.
- **Login/account:** keep code/profile fields visible, errors associated and history readable with long values.
- **Cart/checkout:** preserve line-item identity, amount units, totals and next actions; address/payment fields and dialogs must reflow at zoom.
- **Admin/tables:** reflow into labelled rows or a contained scrolling table without dropping task-critical data. Fold navigation and keep primary actions reachable.
- **Dialogs/drawers:** constrain to the viewport, preserve intentional internal scrolling and focus containment; handle long content and orientation changes.

Use intrinsic sizing and flexible grids with appropriate minimum widths. Keep touch actions large enough to operate, visible keyboard focus, at least 16px mobile form text where needed to prevent involuntary zoom, and readable text under user scaling. Verify at 200% zoom and relevant reflow conditions. Do not fix overflow by hiding required content.

Test long names, translations, fonts, prices, filenames, errors, loading/empty/full data, reduced motion and slow media. Cross-browser acceptance belongs in [QA](TESTING_AND_QA_STANDARDS.md); admin-only screenshots cannot establish whole-application responsiveness.
