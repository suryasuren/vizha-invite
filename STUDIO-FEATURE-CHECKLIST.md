# Vizha Studio — researched feature checklist

Research and local-code review: **4 November 2026**.

This is the working implementation checklist. Checked items are implemented locally; unchecked compound items may be partially implemented. See [implementation notes](STUDIO-IMPLEMENTATION.md) for tested workflows, limitations and dependencies. A checked item does not imply a complete production-readiness or accessibility audit. Priorities are recommendations for Vizha's invitation workflow, not a universal industry certification.

- **P0 — Next/core:** everyday editing, avoiding lost work, or completing the customer journey.
- **P1 — Expanded control:** useful improvements after the core workflow is reliable.
- **P2 — Optional/specialist:** advanced creative work, print production, collaboration or new product lines.
- **Partial:** a related capability exists, but the complete feature is still unchecked.

## Research findings that affect the plan

1. Colour editing should include individual fills, reusable swatches and whole-design styles. Adobe Express documents palette/style updates and linear/radial gradients. For Vizha, the proposed controls below extend those patterns to invitation-specific artwork. [Adobe colour picker](https://developer.adobe.com/express/add-ons/docs/references/ui-components/color-picker), [Adobe styles](https://helpx.adobe.com/express/web/add-images-and-visuals/images-and-backgrounds/apply-styles.html), [Adobe gradients](https://helpx.adobe.com/express/web/add-images-and-visuals/images-and-backgrounds/gradients.html).
2. Selecting several objects, grouping and alignment are established editor capabilities. Canva also distinguishes a full lock from a position-only lock. [Canva grouping and alignment](https://www.canva.com/help/layer-group-align/), [Canva locking](https://www.canva.com/help/lock-and-unlock-elements/).
3. Pixel-level recolouring needs a region selection or mask. Photopea documents colour-range selection, tolerance, contiguous selection and masks that preserve underlying pixels. A general colour picker alone cannot provide that behaviour. [Photopea selections](https://www.photopea.com/learn/advanced-selecting), [Photopea masks](https://www.photopea.com/learn/masks).
4. Invitation workflows extend beyond editing: accurate wording, saved editable drafts, proofs and downloadable output matter. VistaPrint's design article emphasises hierarchy and checking the final details; Corjl and Templett connect personalisation with saving and delivery. [VistaPrint invitation-design article](https://www.vistaprint.com/hub/wedding-invitation-design), [Corjl customer workflow](https://www.corjl.com/en/web/editing-a-design/), [Templett saving](https://templett.com/help/save-your-template), [Templett export preparation](https://templett.com/help/prepare-seller-designs-for-print).

## What “change the colour wherever I want” requires

| Invitation component | Current situation | Appropriate colour tool |
| --- | --- | --- |
| Text | Editable colour exists | Picker, typed HEX/RGB/HSL, swatches, selected-word formatting |
| Paper behind the design | Solid colour exists | Solid/gradient/image background; explain when opaque artwork covers it |
| Vector decorations | Some backgrounds expose separate movable SVG pieces; fill/stroke editing is absent | Select a piece, show its editable colours, change fill/stroke or a specific internal colour |
| Flattened illustrations | Temple, lamps, flowers and paper can be baked into one WebP | Reauthor separate assets for precise object editing; alternatively add optional pixel selections/masks |
| Uploaded photographs | Frame/fit controls exist; image adjustments do not | Whole-photo adjustments, then optional masked adjustments |
| QR code | Dark foreground colour exists | Keep white quiet zone, contrast and proportions protected |
| Vizha watermark | Fixed outside editable layers | Exclude from every colour, opacity, bulk-style and reset action |

**Important dependency:** assigning SVG pieces to image layers makes them independently movable, but does not itself expose their internal fills and strokes. We need a colour-aware asset model. Likewise, changing the canvas background cannot recolour an opaque image placed over it.

**Recommended colour panel:** selected target → solid/gradient → picker and typed value → colours used in design → recent/saved swatches → apply to selection or matching editable colours → reset. Palette extraction and image-region editing belong in secondary controls.

## 1. Colours and backgrounds

- [x] Change the colour of an entire text layer.
- [x] Change the exposed paper/canvas background to a solid colour.
- [x] Choose a sufficiently dark QR foreground colour.
- [x] **P0** Dedicated Colours panel with an explicit target: text, shape, artwork piece or background.
- [x] **P0** Typed HEX and RGB values with validation, alongside the picker; add HSL in expanded controls.
- [x] **P0** Per-vector fill and stroke editing; preserve transparency, shading and colours the user did not select.
- [ ] **P0** Reauthor priority flattened templates into separate paper, border, foliage, lamp, temple and other motif assets. Track which templates support this.
- [ ] **P0** Clear labels for recolourable versus flattened artwork; never present unsupported controls as working.
- [ ] **P0** Colours used in this design, recent colours and reset-to-original colour.
- [x] **P1** Saved palettes and eyedropper; offer a canvas-sampling fallback where a screen eyedropper is unavailable.
- [x] **P1** Extract a palette from a photo or the invitation artwork. [Adobe image palette/gradient tool](https://color.adobe.com/create/image-gradient).
- [x] **P1** Replace matching colours in selected objects or across editable artwork, with a preview and one undo step. Exclude photos, QR codes and watermark unless an applicable explicit control is chosen.
- [ ] **P1** Linear/radial gradients, colour stops, direction and opacity; retain solid-fill mode.
- [x] **P1** Coordinated presets: maroon/gold, ivory/green, pastel floral and other curated Vizha palettes.
- [ ] **P1** Text/background contrast feedback and preview before applying a global palette.
- [ ] **P2** Selective raster recolouring: colour tolerance, contiguous/non-contiguous area, brush/lasso mask, feathering, preserve highlights/shadows and before/after.
- [ ] **P2** Optional tints/shades, colour harmonies, texture backgrounds and blend modes.

## 2. Text and multilingual typography

- [x] Add and edit separate text layers; choose available fonts, size and colour.
- [x] Bold, italic, underline; left/centre/right text alignment; line and letter spacing.
- [x] Six language drafts: Tamil, Telugu, Kannada, Malayalam, Hindi and English.
- [ ] **P0** Font search and previews using the user's actual text; show script compatibility and missing-glyph warnings.
- [x] **P0** Text overflow/out-of-canvas warnings, with fit-to-box and expand-box options. Do not silently truncate names or addresses.
- [x] **P0** Optional inline text editing on the invitation, retaining the properties editor as an alternative.
- [x] **P0** Mixed-language text in one invitation with reliable fallback fonts, shaping, selection and export.
- [ ] **P1** Copy/paste formatting, reusable text styles and reset typography to the template default.
- [ ] **P1** Full supported font weights, vertical alignment, paragraph spacing and precise text-box padding.
- [x] **P1** Different formatting for selected words within one text box.
- [ ] **P1** Guided bilingual layout and copy-layout-to-another-language without silently translating or overwriting wording.
- [ ] **P2** Arched text, monograms, glyph alternatives and restrained outline/shadow effects.
- [x] **P2** Custom font upload with licensing guidance, format validation and reliable export embedding.

For invitation-specific examples, Templett's help catalogue includes typography, arched text and decorative glyph workflows. [Templett editor guides](https://templett.com/help).

## 3. Selecting, moving and arranging

- [x] Select a layer on the canvas or in the layer list.
- [x] Drag, resize, rotate and set numeric position/dimensions.
- [x] Keyboard movement; larger steps with Shift.
- [x] Duplicate, delete, hide/show, lock/unlock, forward/backward one level.
- [x] Centre one layer horizontally; basic horizontal-centre snapping while dragging.
- [x] **P0** Shift-click and drag-selection for multiple elements; select all and clear selection.
- [x] **P0** Group/ungroup; move, resize and duplicate a group together.
- [ ] **P0** Align left/right/top/bottom/vertical centre against the page, selection or a chosen object.
- [ ] **P0** Equal horizontal/vertical spacing and visible alignment/distance guides.
- [x] **P0** Rename layers, drag-to-reorder and send directly to front/back.
- [x] **P1** Position-only locking, so wording can change without disturbing layout.
- [ ] **P1** Click-through selection for obscured layers and isolated editing of one group.
- [x] **P1** Flip horizontally/vertically; aspect-ratio control for all applicable artwork.
- [ ] **P1** Rulers, grids, custom guides, snap toggle and angle snapping.
- [x] **P1** Copy/paste elements across pages or design copies; recover an accidentally deleted group.

The missing grouping/alignment controls follow documented editor patterns, rather than requiring users to position everything by eye. [Canva arrangement controls](https://www.canva.com/help/layer-group-align/).

## 4. Photos, uploads and image editing

- [x] Upload PNG/JPG/WebP, including drag-and-drop; validate type and file size.
- [x] Reuse photos from a local gallery; remove a gallery entry without deleting placed copies.
- [x] Replace a photo while preserving its placement; rectangular, rounded and circular frames.
- [x] Fill/contain fitting and proportional resizing.
- [x] **P0** Non-destructive crop; pan and zoom the photo inside its frame; reset crop.
- [x] **P0** Quality warning based on source pixels versus intended export/print dimensions.
- [x] **P0** Preserve an original asset for re-editing; show compression/size limits clearly.
- [x] **P1** Brightness, contrast, saturation, warmth, tint and reset adjustments.
- [x] **P1** Flip, straighten and set a photo as background.
- [ ] **P1** Optional background removal with restore/erase brush; disclose any external processing before upload.
- [x] **P1** Upload search, rename, collections and storage-usage management.
- [ ] **P2** Sanitised SVG import and additional photo formats after compatibility tests.
- [ ] **P2** PSD/AI/PDF import only with explicit handling of flattened versus preserved layers; do not promise arbitrary import fidelity.

Resizing and cropping are different operations; fitting an image to a frame does not replace a user-controlled crop. [Canva crop guidance](https://www.canva.com/en_gb/help/resize-and-crop/).

## 5. Decorations, shapes and artwork library

- [x] Add the current divider, lotus, botanical sprig and arch assets.
- [x] Separate editable pieces for the bundled vector backgrounds; single layers for raster backgrounds.
- [ ] **P0** Asset metadata: descriptive name, category, editable colours, dimensions and source/license.
- [x] **P1** Searchable Vizha library: flowers, lamps, garlands, temples, borders, religious/cultural motifs and celebration-specific elements.
- [ ] **P1** Favourites and recently used elements.
- [x] **P1** Basic lines, rectangles, ellipses and frames; fill, stroke width/style and corner radius.
- [x] **P1** Replace one decoration with another while retaining placement and approximate size.
- [ ] **P2** Curated coordinated sets and simple custom drawing/path editing for advanced users.

## 6. QR codes and guest actions

- [x] Website/RSVP link, venue/directions, WhatsApp, UPI and plain-text QR payloads.
- [x] Multiple QR layers; editable content and styling after saving/reloading.
- [x] Four body patterns, square/rounded corners and a dark custom colour.
- [x] White margin, square proportions, full opacity and generation-time validation.
- [x] Development tests decode generated examples and a watermarked invitation screenshot.
- [x] **P0** In-product scan verification of the actual composition/export, including size, overlap, watermark and rotation; existing developer tests are not this feature.
- [x] **P0** Human-readable destination/recipient summary and optional caption such as “Scan for directions”.
- [x] **P1** Phone, email, contact card and calendar-event payloads where guest apps support them.
- [x] **P1** Minimum-size guidance based on encoded density and final output, not a single fixed size for every QR code.
- [ ] **P2** Editable destination links, expiry and scan analytics only with a reliable hosted service, clear privacy choices and durable link ownership.

A standard QR needs an unobstructed four-module quiet zone. The current watermark remains protected; future scan checks must evaluate the actual overlaid result and flag failures rather than assume error correction will fix everything. [DENSO WAVE margin guidance](https://www.qrcode.com/en/howto/code.html).

## 7. Canvas, pages and invitation sets

- [x] Template-derived canvas proportions, zoom buttons and Fit.
- [x] **P0** Hand/pan tool, fit selection, explicit 100% view and touch-friendly zoom.
- [x] **P1** Multiple pages, page thumbnails, duplicate/delete/reorder and front/back views.
- [x] **P1** Canvas presets and custom sizes with explicit px/mm/in units and orientation.
- [ ] **P1** Preview consequences before resizing; preserve originals or create a resized copy.
- [x] **P1** Copy selected styles/elements across pages without overwriting other wording.
- [ ] **P1** Matching invitation, RSVP, details and thank-you card sets.
- [ ] **P2** Folded invitations and printer-specific layouts when print products are offered.

Matching stationery sets are an established invitation workflow. [Corjl matching-set support](https://www.corjl.com/en/web/editing-a-design/).

## 8. Saving, history and recovery

- [x] Automatic browser-local saving with visible success/failure status.
- [x] Separate documents per design and language, with legacy wording migration.
- [x] Session undo/redo and protection against losing unsaved changes during language switching.
- [x] **P0** Save a design copy, name a project and return from a visible project list.
- [ ] **P0** Restore one layer or the full original design, with a recoverable snapshot before reset.
- [x] **P0** Download/import an editable project backup; validate before replacing current work.
- [ ] **P0** Crash recovery, version migration, corrupted-draft recovery and storage-full recovery.
- [ ] **P0** Account-based saving and cross-device resume for production use; an account UI demonstration is not a save backend.
- [x] **P1** Named versions and history that survives refreshes.
- [ ] **P1** Multi-tab/conflicting-edit detection and clear offline/reconnected states.
- [x] **P1** Larger local asset storage with explicit storage management and deletion controls.
- [ ] **P2** Share-for-review, comments, approval and collaborative editing with permissions.

Saving an editable project and downloading a finished image are separate customer actions; both need clear success states. [Templett saving guidance](https://templett.com/help/save-your-template).

## 9. Proofing, export and sharing

- [x] Watermarked studio preview of the saved composition; collection previews show the original template independently.
- [x] **P0** Digital PNG/JPG export with explicit dimensions, quality and file-size preview.
- [ ] **P0** Check final output for missing fonts/images, clipped wording, off-canvas elements and low-resolution photos.
- [x] **P0** Actual exported-file QR scan check, plus a phone-testing step.
- [ ] **P0** Final proof covering names, dates, times, venue, language and QR destinations; require user confirmation before an irreversible paid/print action.
- [ ] **P0** If checkout is introduced: validate purchase rights server-side before producing authorised final output. Keep current preview-watermark rules intact until that workflow is defined.
- [ ] **P1** PDF export, selected-page export and a phone-friendly sharing version.
- [x] **P1** Download/retry feedback and sharing through supported device apps, with a download fallback.
- [ ] **P2 / Print launch requirement** Bleed, trim/safe-area guides, crop marks, effective-resolution checks and printer-specific export settings.
- [ ] **P2 / Print launch requirement** ICC-profile-aware colour conversion and soft proofing only when a real print pipeline is available.
- [ ] **P2** Batch export of matching invitation sets or guest-name variants.

Templett documents format choices and inspecting the actual exported file; Canva documents margins/bleed. Printer requirements should determine print settings. [Templett export preparation](https://templett.com/help/prepare-seller-designs-for-print), [Canva print guides](https://www.canva.com/help/margins-bleed-crop-marks/).

**Do not copy an “exactly matches print” promise from the reference.** An RGB-to-CMYK number conversion alone is not a print simulation. Output depends on profiles and the printer/ink/paper combination, and viewing conditions still limit soft-proof accuracy. [Adobe colour-printing guidance](https://helpx.adobe.com/ee/photoshop/kb/preparing-print-photoshop.html).

## 10. Invitation-specific assistance

- [x] **P0** A simple details form for names, event date/time, venue and RSVP alongside free-form canvas editing.
- [x] **P0** Review reminders for all event details; warn about remaining sample wording without silently changing cultural or family names.
- [ ] **P1** Curated wording examples by occasion and language, reviewed for natural usage.
- [ ] **P1** Optional bilingual invitation presets, respectful cultural asset categories and clear font recommendations.
- [x] **P1** Multiple event blocks: ceremony, reception and other functions, each with its own time/location.
- [ ] **P2** Guest-name personalisation, matching envelopes and batch invitations.
- [ ] **P2** Hosted RSVP pages, guest lists, reminders and event websites as separate service features; a QR pointing to an RSVP URL does not provide an RSVP backend.

Invitation design guidance supports readable hierarchy and reviewing details before delivery; the specific South Indian/multilingual assistance above is a Vizha recommendation. [VistaPrint design article](https://www.vistaprint.com/hub/wedding-invitation-design).

## 11. Mobile use, accessibility and guidance

- [x] Responsive canvas/properties/library layout; labelled controls and numeric transform fields.
- [x] Keyboard layer movement, focus indicators and keyboard shortcuts for supported operations.
- [x] **P0** Always-accessible mobile undo/redo; the current history buttons are hidden at narrow widths.
- [ ] **P0** Comfortable touch targets, better handles, mobile properties drawer and keyboard-safe canvas positioning.
- [x] **P0** Click/tap alternatives for new drag interactions, including grouping/reordering/cropping.
- [ ] **P0** Keyboard and screen-reader review of all new tools; announce selection, save failures and validation errors clearly.
- [x] **P1** Short first-use guidance, tooltips, shortcut reference and contextual help.
- [x] **P1** Clearly indicated selection, locked state, unsupported edits and recoverable errors.
- [ ] **P1** Browser/device matrix covering Safari, Chrome, Android and iOS; larger-text and reduced-motion checks.

Keyboard support alone does not replace a click/tap alternative for dragging. [W3C dragging guidance](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html).

## 12. Creator controls and product safeguards

- [x] Watermark is outside the editable layer list.
- [ ] **P0** Template manifests defining editable text, recolourable regions, protected artwork and allowed fonts.
- [x] **P0** Reset, group, bulk recolour, import and copy operations must never make the watermark editable.
- [ ] **P0** Asset/font licensing records and safe validation for imported project files or future SVG support.
- [ ] **P0** Verify original template appearance in the collection, and edited-document parity across studio preview, save/reload and export.
- [ ] **P1** Designer-controlled content-only templates and unrestricted templates with clearly different capabilities.
- [ ] **P1** Server-side enforcement of paid assets/downloads when commerce launches; browser-only restrictions are not tamper-proof.
- [ ] **P2** AI-assisted wording, translation, layout suggestions or artwork generation only as optional, reviewable actions. Do not silently alter names, facts, religion-specific artwork or translations.

## Suggested implementation order

| Stage | Deliverable | Key dependency / completion check |
| --- | --- | --- |
| 1 | Colour-ready artwork model and Colours panel | Recolour a selected flower/border without altering paper, wording, photo, QR or watermark; save/reload and undo exactly |
| 2 | Everyday layout and typography | Multi-select/group/align; script-aware fonts; long-wording warnings; no unintended clipping |
| 3 | Photo editing and project recovery | Crop/pan/adjust with originals retained; project backup/reset/version recovery |
| 4 | Reliable final delivery | Export parity, font/image checks, QR checks at actual output size and a clear review step |
| 5 | Larger workflows | Multi-page sets, cloud projects/review and print options when their services exist |
| 6 | Specialist tools | Raster masking/recolouring, complex imports, collaboration and optional AI |

Stages 1–4 are the recommended focus for a broadly capable invitation editor. There is no defensible percentage of “all editing needs” without observing real users. Specialist tools should be driven by actual customer demand rather than the size of a competitor's toolbar.

## Acceptance checklist for every new editing feature

- [ ] Works with the relevant layer type; unavailable capabilities are explained.
- [ ] Undo/redo, reset and duplicate retain correct state.
- [ ] Save/reload and language switching preserve changes without modifying another draft.
- [ ] Studio preview, saved/reloaded document and export match; storefront previews remain the original template.
- [ ] Works with Tamil and the other supported scripts, long wording and mixed-language text.
- [ ] Works using mouse, keyboard and touch alternatives.
- [ ] Handles missing files, malformed imports, storage exhaustion and interrupted work without false “saved” messages.
- [ ] Preserves watermark rules and QR readability checks.

## Local evidence reviewed

- `assets/studio.js`: selection, typography, transforms, history and language workflow.
- `assets/studio-tools.js`: photo library, replacement and QR forms.
- `assets/studio-qr.js`: payload generation, colour checks and pattern styles.
- `assets/studio-document.js`: persisted layer schema and shared preview renderer.
- `assets/studio.css`: desktop/mobile controls.
- `README.md`, `ui-checks/studio/report.json`, `ui-checks/studio/media-report.json`: documented scope and prior verification.

## Implementation update — 4 November 2026

The studio now includes additional tools in `assets/studio-advanced.js`, `assets/studio-advanced.css` and `assets/studio-export.js`. All six automated studio suites passed; see [implementation notes](STUDIO-IMPLEMENTATION.md) for evidence and limits.

Unchecked does not always mean absent. These compound items are deliberately left unchecked until all parts work:

- **Colours:** editable vector fills/strokes, used/recent colours, basic two-colour gradients, blend modes and colour-tolerance raster editing exist. Full gradient-stop controls, contrast analysis, harmonies and brush/lasso/feather masks remain.
- **Typography:** format copying/reset, padding, vertical alignment and selected-word bold/italic/underline work. Reusable styles, full weights/paragraph spacing, glyph diagnostics and advanced curved text remain. Language layout copying is available; guided bilingual presets are not.
- **Arrangement:** page/selection alignment and distribution work. Key-object alignment, distance guides, custom grids and group isolation remain.
- **Assets:** new motifs have metadata and favourites; recently used items and complete metadata/licensing coverage across the existing catalogue remain. SVG import and numeric-point drawing work; additional formats and complete coordinated sets remain.
- **Recovery:** reset has session undo, automatic recovery copies persist, damaged drafts are preserved and conflicting tabs are detected. Permanent pre-reset/resize versions, full version migrations and offline/reconnection handling remain.
- **Export:** PNG/JPG and multi-page RGB raster PDF proofs work, with actual output QR scanning and a detail-review checkbox. Selected-page export, comprehensive preflight, print production and paid final delivery remain.
- **Invitation assistance:** English wording starters and guest-name PDF proofs work. Native-reviewed multilingual examples, bilingual presets and matching envelopes remain.
- **Accessibility:** visible mobile undo, full-width properties, labelled controls, focus restoration and non-drag alternatives are verified in Chromium. A complete screen-reader and real-device browser matrix remains.
- **Safeguards:** import validation and watermark separation are implemented. Complete template capability manifests, per-asset licensing inventory and parity checks across every template remain.

Cloud accounts, cross-device saving, live review/collaboration, hosted RSVP responses and paid final downloads require an online service. None is currently connected. Independent editing of objects baked into flattened images also requires separately authored source assets.


## Text library and inspector update — 4 November 2026

- [x] Dedicated Text tab with heading, subheading and body commands.
- [x] 30 presets per supported language: English, Tamil, Telugu, Kannada, Malayalam and Hindi (180 total).
- [x] Nine occasion pairings, nine complete invitation bodies and twelve headings/blessings per language.
- [x] English always available; regional choices follow the invitation language. Search, type filters and language jump controls.
- [x] Locally hosted font families grouped into English, selected language and uploaded fonts.
- [x] Independent text lines with atomic preset undo; explicit placeholders for event information.
- [x] Visible alignment, font family/weight/size, colour, B/I/U/strike, paragraph alignment/case/spacing, opacity and blending controls.
- [x] Existing transforms, flips, position and proportional sizing retained; straight/arc text added for short headings.
- [x] Draft validation, save/restore and proof rendering preserve new formatting.
- [x] Automated checks cover all six language libraries, insertion, search, undo, formatting persistence, arc export, full-page rejection, font failure/retry and mobile widths.

Regional wording is an editable starting point; native-speaker editorial approval has not been performed. Arc text uses a single line and layer-wide typography, rather than per-word rich formatting. Font families are actual bundled families (four Tamil, two each for Telugu/Kannada/Malayalam/Hindi, and six English), not renamed duplicates.

## Contextual properties inspector — 4 November 2026

- [x] Reference studio reviewed directly for selected text and temple artwork; notes and screenshots in `../research/studio-inspector/`.
- [x] Selection-specific controls for text, uploaded photos, raster illustrations, vector artwork, QR codes, locked layers, multiple selection and empty canvas.
- [x] Object identity, collapsible sections and remembered section state, with scroll reset when switching objects.
- [x] Text alignment, typography, paragraph settings, opacity, geometry and existing advanced text tools retained.
- [x] Image fit/crop, flip, brightness, contrast, saturation, sepia and hue adjustments; numeric values paired with sliders.
- [x] Photo replacement, frames, original recovery and use-as-background retained.
- [x] QR-specific editing and proof checks; opacity and flip tools omitted to preserve scanning safeguards.
- [x] Stable canvas/image/control nodes during edits, live drag coordinates and focused-input handling when changing selection.
- [x] Shared preview/export renderer and persisted document schema support raster illustration adjustments.
- [x] Inspector tests cover rapid selection, DOM stability, composition-event handling, undo, persistence, direct canvas selection, numeric limits, position locks, photo controls and responsive labels/layout.

The reference's AI upscaling, automatic subject segmentation and clip-to-layer action are not implemented here. The available raster tool performs selective colour recolouring/erasure. Test results and device coverage limits are recorded in `ui-checks/studio/TEST-RESULTS.md`.

## Operated reference and compact inspector — 4 November 2026

See [the detailed comparison](STUDIO-REFERENCE-COMPARISON.md) for directly observed behaviour, implemented equivalents and remaining gaps.

- [x] Separate visible Chrome session used to exercise the reference birthday editor.
- [x] Compact grouped typography, segmented alignment, linked opacity controls and inline geometry.
- [x] Searchable font-preview dialog with load-error handling, Escape and focus restoration.
- [x] Floating selection commands and direct in-frame crop dragging.
- [x] Position/size conversion between px, mm and inches; rotation presets.
- [x] Five curved-text shapes and sixteen standard blend modes with document validation.
- [x] Direct QR colour changes with contrast rejection and undo.
- [x] Dedicated workflow tests added alongside the existing regression suites.

Remaining scope is explicitly listed in the comparison; this update does not claim full competitor feature parity.
