# Studio implementation status

Reviewed 4 November 2026. The local studio has been substantially expanded. **The complete feature roadmap is not finished.** This document separates working local features from partial tools and services that need an online system.

## Working local workflows

- A framed, responsive studio with Layers, Elements, Photos, QR code, Details, Colours, Pages and Projects. Mobile has dedicated Canvas, Tools and Properties views and visible undo/redo.
- Multiple selection, groups, group transforms, alignment against page/selection, distribution, layer naming/reordering, position locking, flips, and copying elements or formatting.
- Inline wording editing, mixed-script fallbacks, fit/expand text controls, selected-word bold/italic/underline, text padding and vertical alignment, and validated custom font uploads.
- HEX/RGB/HSL colour entry, vector colour replacement, paper gradients, saved/recent colours, custom palettes, palette extraction, a screen eyedropper with canvas-sampling alternative, and previewed palette changes.
- Photo crop/pan/zoom, adjustments, frames, original-file preservation, replacement, searchable uploads and local storage management. Colour-tolerance raster recolouring/erasing supports connected or global regions with an original-image reset.
- Additional original SVG motifs, basic shapes, library search/favourites, decoration replacement, sanitised SVG upload, and a drawing pad with numeric point entry.
- Extra phone, email, contact and calendar QR payloads. The actual watermarked output is decoded before downloading; a failed scan blocks delivery.
- Multiple pages, thumbnails, page ordering, custom dimensions, details forms, additional event blocks, and a reviewed copy-layout-to-another-language flow that preserves matching destination wording.
- Named project copies, editable JSON backups, IndexedDB recovery snapshots, conflicting-tab detection and preserved unreadable drafts.
- Watermarked PNG/JPG and multi-page raster PDF proofs, download/share feedback, a review confirmation, and guest-name proof batches. The Vizha watermark remains outside editable layers. Collection previews show the original template; saved edits are restored only inside the studio.

## Limits and unfinished work

- Flattened template artwork is still a single image. Precise independent editing of its lamps, flowers and temple requires separate source assets; selective pixel recolouring does not recreate those objects.
- Font search/script diagnostics, richer gradients, full text contrast analysis, advanced paragraph/word styling, arched text, rulers/custom guides, key-object alignment and group isolation remain incomplete.
- Raster tools do not yet include brush/lasso/feather masks or AI background removal. SVG import is deliberately restricted. There is no general PSD/AI/layered-PDF import.
- Coordinated stationery presets, native-reviewed wording in six languages, bilingual presets, complete version migration/offline handling and permanent pre-resize snapshots remain unfinished.
- Active drafts still use localStorage, which has a small browser quota. IndexedDB holds project copies and original uploads. Save failures are reported; keeping original uploads does not remove the active-draft quota.
- Placed photo copies are optimised to a maximum 1200 px edge. Originals are stored separately on this device. Download originals separately when moving projects; JSON backups contain placed copies, not the complete original-file library.
- Current limits include 12 pages, 150 layers per page, four custom fonts, 20 guests per proof batch and 24 million rendered pixels per exported page. Large documents may exceed browser memory or storage limits sooner.
- PDF output is raster RGB at a fixed 300-PPI page interpretation. It is not a printer-specific, ICC-managed, bleed-ready production PDF. Complete font/image/output preflight and selected-page PDF controls remain unfinished.
- Cross-device accounts, collaboration, hosted RSVP pages, guest-response storage, paid download entitlements and optional remote AI need a deployed backend and defined service configuration. They have not been simulated or connected.
- Keyboard/naming/focus/responsive checks passed in Chromium. A complete screen-reader and real-device Safari/iOS/Android review is still needed; this is not a WCAG certification.

## Main files

- `assets/studio-document.js`: validated document data and shared preview rendering.
- `assets/studio.js`: canvas editing, selection, history and editor integration.
- `assets/studio-advanced.js` and `assets/studio-advanced.css`: expanded tools and responsive interface.
- `assets/studio-tools.js` and `assets/studio-qr.js`: uploads and QR creation.
- `assets/studio-export.js`: rendered proofs, output scan checks and PDF generation.
- `studio/index.html`: studio entry point and local script dependencies.
- `assets/info-pages.js`, `scripts/render-info-pages.py`, `privacy/index.html`: browser storage clearing/disclosure for the new local stores.

## Verification

Run `npm run test:studio` from this project. The original six suites cover:

1. Existing studio behavior, language drafts, reload/history, preview parity and storage errors.
2. Media and QR workflows, including 32 QR style decoding combinations.
3. Advanced colour, grouping, pages, projects and actual exported QR checks.
4. Mixed-script/rich text rendering, two-page PDF, original photos, crop/filter persistence and sanitisation.
5. Custom fonts, drawing, palettes, custom sizing, editable backup import and language layout copying.
6. Named controls across eight panels, dialog focus/Escape/restoration, mobile undo and viewport reflow equivalent to a desktop at 200% zoom.

The expanded eleven-suite regression also covers document/QR boundaries, failure and recovery paths, arrangement and editing journeys, export failures/races, and all 49 catalogue templates. See [the test plan](ui-checks/studio/TEST-PLAN.md) for success, failure and edge-case scenarios, and [the generated results](ui-checks/studio/TEST-RESULTS.md) for the latest execution status. Remaining manual scenarios are explicitly unverified; passing these tests does not finish the product roadmap or certify every browser/device combination.

Every suite starts a fresh temporary Chrome profile. The browser-data deletion test additionally checks its temporary-profile and fixture markers; existing user browser data is not touched.

Screenshots are under `ui-checks/studio/`, including `advanced-inspection/desktop-fold.jpg` and `advanced-inspection/mobile-fold.jpg`. Tamil/English export and the two-page PDF are retained for inspection.

The design source lint passed. The visual inspector was run at 1512, 1024 and 390 px with documented exceptions: existing brand fonts/palette, regional invitation fonts, intentionally scaled thumbnail wording, and the protected low-opacity watermark. Its covered-text heuristic forces pointer events on overlays and mistakes that watermark for an opaque obstruction. These exceptions are not evidence of a complete accessibility audit.
