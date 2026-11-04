# Studio interaction comparison — 4 November 2026

Reference: [Cards for Knots birthday studio](https://cardsforknots.in/astudio/?asib_template_id=227). The earlier temple review used template 243.

## Scope and evidence

Operated the public birthday editor in a separate **visible Chrome window on this computer**. The user's existing Chrome debugging endpoint was unavailable. A temporary browser profile kept exploratory edits separate from the user's tabs and drafts; that session was closed after review. No save, purchase, sharing, upload of personal files or backend integration was performed.

Evidence lives in `../research/studio-inspector/deep-*.json` and matching screenshots. Observations describe the visible editor and the actions below, not an audit of the competitor's source or every backend capability.

### Operated directly

- Selected birthday text and illustration layers on the canvas.
- Increased text size and undid it; opened the on-canvas text editor.
- Opened the font picker and selected a different font.
- Opened common-angle choices.
- Entered image crop mode and exited it.
- Opened the QR library, added a QR placeholder and generated a sample `example.com` link.
- Changed the selected text path to Circle and undid the change.
- Opened Colour, Uploads, Text and the save-options menu.
- Attempted the clip command; a reliable clipping-result verification was not obtained. Treat clipping as an advertised option, not a proved implementation.

## What makes the reference easier to use

1. The selected object's identity stays at the top.
2. Controls are short, aligned rows, not a long sequence of full-width form labels.
3. Page/selection alignment and paragraph alignment are direct choices.
4. Size and weight share a row; common typography stays together.
5. Colour/opacity/geometry have predictable positions for each object type.
6. A small toolbar beside the selection handles repeated commands.
7. Font previews and on-canvas crop/edit actions reduce trips between the canvas and panels.
8. Sections collapse without changing the selected object.

Vizha keeps its own burgundy palette, type, artwork and wording. The implementation follows these interaction principles without importing the reference site's code, fonts or artwork.

## Comparison and implementation checklist

| Area | Reference observation | Vizha after this change |
| --- | --- | --- |
| Contextual properties | Different text/image/QR panels | Implemented: text, raster, photo, vector, QR, locked, multi-selection and canvas states |
| Compact hierarchy | Selected object, short sections, dense rows | Implemented; primary text controls through geometry visible at 1512 × 982 |
| Alignment reference | To selection / To page | Implemented as direct segmented choices; selection bounds requires multiple objects |
| Six alignment actions | Left/centre/right/top/middle/bottom | Implemented; position-locked objects protected |
| Paragraph alignment | Four direct choices | Implemented with labelled buttons and selected state |
| Font picker | Search, visual samples, favourites, extensive font library | Search and previews implemented; English plus selected regional fonts and uploaded fonts retained. Font favourites and equivalent library breadth remain |
| Font size and weight | Shared row, stepper, presets | Implemented shared row, existing stepper and native numeric suggestions; sizes explicitly use px |
| Type decoration | Bold, italic, underline, strike | Implemented; colour swatch alongside |
| Letter case | Sentence/lower/upper/title | Original/lower/upper/title implemented. True sentence-case transformation remains |
| Spacing | Preset menus and physical typographic units | Existing line-height ratio and letter spacing in px retained; not identical to reference's pt/per-mille controls |
| Opacity | Slider and numeric field together | Implemented with linked values; QR remains fully opaque |
| Blending | 17 entries including Dissolve | 16 standard CSS blend modes implemented, validated and persisted. Dissolve is not implemented |
| Position and size | Inches with proportion lock | px/mm/in display and entry implemented, at an explicitly stated 300 dpi conversion; proportion and position locks retained |
| Rotation | Numeric angle and common angles | Implemented, with undo |
| Floating quick tools | Edit, copy, centre, middle, delete, forward/back | Implemented edit, duplicate, centre, middle, forward/back and delete; hidden for locked/multi selections and on mobile |
| Text editing | Edit button and inline canvas editing | Existing inline editor exposed in the quick toolbar; header pencil jumps to the wording field |
| Text paths | Arch up/down, Circle, Wave, Rise; ring fill / multi-line warping | Five path shapes implemented for one-line headings. Multi-line warping, ring fill and per-word path typography remain |
| Image cropping | Crop mode with dragging and crop frame handles | Added in-frame dragging with existing crop zoom/position/reset; existing object resize handle remains. No independent crop-boundary handles yet |
| Image adjustments | Brightness, contrast, saturation, sepia, flip | Implemented, plus hue; preview and export share rendering |
| Background removal | Advertises AI removal | Not implemented; existing selective colour erasure is available and labelled accurately |
| Upscaling | Advertises local Swin2SR AI upscale | Not implemented; model loading, licensing, processing failures and output quality require a separate implementation |
| Clip to layer below | Advertised for text/shape/image masks | Not implemented; see observation limitation above |
| QR colour | Colour selector with Generate action | Direct right-panel colour application added, with dark-colour validation and undo |
| QR styling | 5 bodies, 6 frame choices, 5 centres | Vizha currently has 4 body styles and square/rounded finder choices; additional decorative styles remain |
| QR payload assistance | Freeform link/UPI/text content | Vizha retains structured website, venue, WhatsApp, UPI, text, phone, email, contact and calendar forms |
| QR safeguards | Opacity/blend exposed | Intentional difference: square dimensions, white quiet zone and full opacity protected; proof scanning retained |
| Colours | Solid/gradient, used/recent, harmonies, CMYK preview | Existing solid/two-colour gradient, swatches, colour edits retained; harmonies and verified print colour management remain |
| Uploads | JPG/PNG/SVG/WebP; advertises PSD/AI/EPS | Existing photo upload and sanitised SVG import retained. Layered PSD/AI/EPS import remains |
| Artwork and text library | Large categorised assets and multilingual text presets | Existing original library and 180 text presets retained; asset/font counts are not equivalent |
| Save and output | Save, watermarked draft, share, cart | Existing local autosave, backups, named projects and watermarked proofs retained; hosted sharing and paid final delivery remain |
| Theme and panels | Dark theme and panel-hide toggles visible | Current light theme and mobile panes retained; equivalent desktop toggles/dark theme remain |
| Guidance | Sample-date and editing hints | Existing notices/help retained; proactive event proofreading/transliteration is not implemented |

## Reliability and accessibility

- Existing keyed DOM reconciliation retained: typing and slider updates preserve canvas and image nodes.
- Native buttons/inputs/selects/details and a modal font dialog; labelled icon controls, focus restoration, Escape and font-load errors.
- Desktop controls compacted without shrinking mobile interactive buttons below 44px.
- Wording remains accessible from the selected-object pencil and keyboard-operable disclosure.
- Crop gestures record one undo action per drag. Unit switching does not mutate geometry. Unit entry commits canonical pixel values.
- QR colour rejection leaves the old QR unchanged.
- Canvas, previews, saved documents and exports share the text-path and blend representation.

## Verification and remaining limits

Automated evidence: `ui-checks/studio/TEST-RESULTS.md`, `inspector-report.json`, `inspector-workflow-report.json`. Workflow tests cover compact layout, direct choices, font search/apply/failure/Escape/focus, unit conversion, angle undo, floating actions, crop gestures, text paths, blend modes, QR colour rejection and responsive touch targets.

This is **not full feature parity**. The remaining rows above are real scope, not hidden behind placeholder controls. Tests use Chromium and synthetic input-method events. Safari, real iOS/Android devices, screen readers, native-language editorial review and production print workflows still need separate validation.

Implementation references: [CSS blending](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/mix-blend-mode), [SVG text paths](https://developer.mozilla.org/en-US/docs/Web/SVG/Reference/Element/textPath).
