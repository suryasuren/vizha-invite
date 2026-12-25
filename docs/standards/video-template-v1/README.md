# Vizha Video Template Specification 1.0.0

Adopted 25 December 2026 for new video invitation masters. The [admin importer and worker](OPERATIONS.md) produce private drafts and watermarked proofs. Public release and paid delivery are separate steps. This document grants no release approval.

**For Premiere editors** use the [one-page authoring checklist](AUTHORING.md) at the beginning and end of each project.

## 1. What the website reads

One ZIP represents one revision of one film. Its root contains these entries, with matching case and no enclosing folder.

```text
template.json
fields.json
timeline.json
thumbnail.webp
preview.mp4
Media/background.mp4
Fonts/...
Audio/mix.wav
motion.json
```

| Entry                                         | Required interpretation                                                                                                                                                |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [template.json](schemas/template.schema.json) | Identity, version, renderer profile, locales, timebase and inventory of media and font faces                                                                           |
| [fields.json](schemas/fields.schema.json)     | Ordered customer form, sample data and value constraints                                                                                                               |
| [timeline.json](schemas/timeline.schema.json) | Scene markers and ordered layers binding form fields to visible positions                                                                                              |
| `Media/`                                      | One private, silent, fully graded, continuous background MP4. Bake in fixed cuts, motion and transitions. Remove every replaceable letter, photo and engraving         |
| `Audio/`                                      | One rights-cleared, aligned PCM WAV mix if specified. Omit for `audio: null`                                                                                           |
| `Fonts/`                                      | Every referenced, approved face including required collection index or variable weight                                                                                 |
| `preview.mp4`                                 | Silent, half-resolution clean background with a baked-in preview watermark, identical frame indices. Apply editable content at playback. Watermark must remain visible |
| `thumbnail.webp`                              | Static 540 × 960 catalogue cover using approved sample details only                                                                                                    |

Media and font paths come from the manifest. The filenames above illustrate a valid package. Each JSON file is one UTF-8 object with unique keys. The linked JSON Schemas (draft 7) are normative for structure. The cross-file, media and publication rules below are mandatory in addition. Reject unknown properties, versions, profiles or enum values. Report the failing filename, location, field or layer and a corrective message.

V1 targets portrait 1080 × 1920, square pixels, progressive constant 24, 25, 30, 50 or 60 fps. Duration = `frames / fps`, at most 300 seconds. Master and preview use H.264 MP4, SDR Rec.709, 4:2:0, zero-based presentation timestamps. WAV is stereo 48 kHz PCM, 16 or 24 bit, starts at frame zero and matches duration within one frame. Final MP4 uses the source timebase and frame count, H.264, fast start, and AAC stereo 48 kHz when audio exists. Preserve the approved grade, aspect, mix and timing. Do not interpolate frames.

## 2. Identity and revision control

- `specVersion` identifies this format. `templateKey` is a stable internal slug chosen by the author. It carries no catalogue numbering or access authority. The server binds it to an authorised template record. Video product codes remain unassigned until the owner defines the mapping. Reserve `VI-01` for digital e-invitations.
- First `revision` is 1. The server allocates subsequent integers sequentially, verifies the expected previous revision and rejects collisions. Repeating the identical upload is idempotent. A changed font, sample, layer, media file, timing or binding creates a new revision.
- Record server-computed SHA-256 and length for each file, the aggregate revision identity, validation report, engine build, locale data version and approver. Reuse a published revision only by reference. Rollback changes the active pointer to a previously approved revision. Preserve assets needed for existing purchases and saved designs.
- Schema patches clarify behaviour without changing valid output. Minor versions add optional capabilities. Breaking changes require a major version and explicit migration. A reader must explicitly support the supplied version before import. Keep existing renderers available for existing snapshots.

## 3. Field model

One **field** represents a customer answer. One **layer** represents one use of that answer. Bind by stable ID. Use lowercase ASCII dot-separated names such as `couple.groom` and `opening.groom`. Start each segment with a letter. Use group names and labels for display. Never rely on array positions, timestamps, human labels or Premiere track numbers for identity. Keep meanings stable across revisions and retire obsolete IDs.

Generate groups in first-appearance order and fields in document order. Use one control per field. Each field and layer ID must be unique within its own list. Each field must be referenced. Sample data drives demonstrations and validation. Start `use: personal` answers empty. For `use: wording` offer the sample as editable copy with an explicit choice to keep it. Only text and character fields can use wording. Only confirmed values can enter a purchase. A missing required value blocks checkout.

| Type        | Canonical value                                                                                                                               |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `text`      | Single-line Unicode string, 1–100 extended grapheme clusters up to `maxLength`                                                                |
| `character` | One extended grapheme cluster, `maxLength` = 1                                                                                                |
| `date`      | Valid Gregorian calendar date in `YYYY-MM-DD`, without time zone conversion                                                                   |
| `time`      | Local event time in 24-hour `HH:mm`, 00:00 through 23:59                                                                                      |
| `photo`     | Opaque ID of an authorised, validated customer photo. Empty sample uses the standard placeholder. Sales require a tested owned-photo pipeline |

Trim outer whitespace and normalise to NFC. Reject line breaks, controls, invisible directional overrides and unsupported glyphs. Preserve combining marks and legitimate shaping sequences. Accept an empty string for optional values. The package contains sample values only. Never accept paths, scripts, markup, embedded images or expressions as executable input. Validate the exact field ID set and value types server-side.

### Binding and customisation

1. Each text layer resolves its `field` using its `format`. `plain` accepts text or character. `initial` uses the first grapheme of a name. `clock` accepts a time. `longDate`, `upperDate`, `weekday` and `fullDate` accept dates. `cityTime` accepts text plus exactly one `timeField` of type time. Forbid `timeField` on other formats. A photo layer binds only to a photo.
2. In `en-IN`, 2027-01-14 renders as “14 January 2027”, “14 JANUARY 2027”, “Thursday” or “Thursday, 14 January 2027” respectively. 18:30 renders as “6:30 PM”. Use a full month name and unpadded day. Pin equivalent locale data and test each declared language. `cityTime` joins nonempty parts with three spaces, a middle dot and three spaces.
3. Add any literal `prefix` and `suffix` once, only around a nonempty result. Empty output hides that layer, leaving timing unchanged.
4. `override: true` permits a separate literal replacement keyed by layer ID, applied **after** formatting and affixes. An absent override inherits the binding. An empty override hides that occurrence. Reset removes the override. Limit overrides to 100 graphemes, one for engravings. Required source fields still apply. Show hidden or independently changed occurrences during confirmation. A linked edit must flag existing exceptions for re-confirmation.
5. Validate every resolved occurrence after edits. Reconfirm the full preview after any change, including overrides, locale or photo. Freeze the exact inputs, overrides, resolved strings, asset references and revision with the order.

## 4. Timeline and animation

`scenes` are seek markers with unique IDs, ascending from frame 0. The next start ends each scene. The final scene runs to `frames`. Layer timing is absolute, so a title may cross a scene cut. Paint the background first, then layers in array order, with later layers on top. All indices are integers.

```text
start        hold                 release        end
  |-- enter --|------ readable ------|--- exit ---|
```

Require `0 ≤ start ≤ hold < release ≤ end ≤ frames`. Start is inclusive and end is exclusive. Equal adjacent entrance or exit boundaries mean an instant cut. During entrance use progress from 0 to 1 over `start…hold`, during exit from 1 to 0 over `release…end`. For core presets ease progress p with `p²(3 − 2p)`, clamped to [0,1]. Hold at full opacity. No rendering beyond the declared range.

| Core preset | Behaviour                                                                              |
| ----------- | -------------------------------------------------------------------------------------- |
| `still`     | Full opacity throughout. Require hold = start and release = end                        |
| `fade`      | Opacity follows eased progress                                                         |
| `rise`      | Fade plus downward offset of 24 master pixels times the remaining transparency         |
| `focus`     | Fade plus Gaussian blur with sigma of 6 master pixels times the remaining transparency |

The `core.v1` profile supports these four motions with the three required JSON documents. The reusable `motion.v1` profile also requires [motion.json](schemas/motion.schema.json). Both profiles use the same engine. Only data belongs in a ZIP. Export fixed choreography into the clean footage. Express dynamic details using the following tracks.

- `titles` maps layer IDs to their frame origin, direction and per-frame shadow opacity. Use one entry for every touch, clasp, arch, silk, garden, lamp or pool layer. A silk wipe may supply per-frame reveal positions in master pixels. The shadow and reveal arrays begin at the layer start and cover its duration.
- Optional `shades` control contrast bands using a start frame, edge, centre, width and per-frame opacity array. An optional `occlusion` track masks saturated magenta foreground objects between its top and bottom bounds.
- An optional `surface` supplies a start frame and one six-number affine matrix per frame, in row-major order. All engrave layers share a 370 × 370 local surface and the same interval. These transforms place the surface on the master. Use single graphemes.
- Optional `stroke` sets the extra outline width from zero to four half-pixels on title masks. Every motion uses the same scale and timing in a proof and final render.
- Any new design using supported primitives needs only a new package. A new reusable capability requires a reviewed engine change. Keep individual layer names, frame cues, colours, font choices, customer samples and artwork out of the application.

Coordinates use master pixels from the top left. `x` anchors the left edge, centre or right edge of the text line according to `align`. `y` centres the line vertically. Use the resolved font face at `size` pixels, collection `index` (zero-based) and declared variable `weight` if present. `tracking` is extra spacing in master pixels between shaped clusters. `color` is sRGB hex. For core text, scale around the anchor by `1 + drift × (u − 0.5)` where u runs linearly from 0 to 1 over the layer. Use zero for no drift.

Measure with the actual font and script shaping. Reduce the font by whole pixels only until it fits `maxWidth`, never below `minSize`. Check vertical bounds, motion, accents, clipping and unintended collisions. If it still fails, identify the occurrence and block approval. Never truncate or silently substitute a font. For photos, centre the rectangle at (x,y), preserve aspect ratio and either crop centrally with `cover` or fit with transparent margins using `contain`. Omit empty optional photos. Respect validated orientation.

## 5. Preview and publication gates

1. **Intake.** Check admin permissions and environment. Restrict ZIPs to regular, explicitly declared files, at most 64 entries, 2 GiB compressed, 4 GiB expanded, 1 MiB per JSON, 32 MiB per font. Enforce limits during extraction. Reject absolute paths, traversal, backslashes, case collisions, symlinks, duplicate entries, nesting of archives, encryption, executable content and external references. Isolate and bound decoding. Check file signatures and actual decodability. Leave active content untouched on failure.
2. **Validate.** Check schemas, references, supported profiles, layer geometry, samples and safe lengths. Verify media streams, duration, font face indices, glyph coverage and commercial permissions for footage, fonts and music including their intended preview distribution. Require explicit approval for each locale. Protect source files and customer assets. Publish only authorised derivatives.
3. **Preview.** Use the same timing, resolved values, shaping, layout and motion for preview and final. Scale from master coordinates by 0.5 for the proxy. Stream approved preview audio separately if present. Keep paid media private. If browser layout diverges, use a watermarked proof from the trusted renderer or hold publication.
4. **Proof.** Render defaults, alternate names, maximum fitting text, optional blanks, explicit overrides, non-ASCII names and every enabled locale. Verify distinct repeated placements and fallback failure for unsupported input. Check all starts, holds, releases, final visible frames, cuts and the last frame. Require identical text and frame boundaries, anchor agreement within one preview pixel after scaling, and audio alignment within one frame. Check watermark visibility on the editing proof and its absence on the 720 × 1280 public clip and final export. Human review covers readability, animation, music and composition.
5. **Publish.** Require review and publish permissions, a successful test export and recorded approval for that exact revision. Separate Staging and Production. Start with manual delivery approval. Keep delivery policy, pricing, access roles and payment status in server records. Never derive them from the package.
6. **Fulfil.** On verified payment, queue one job per purchased item and correction version. Render from that frozen snapshot in isolation, verify the resulting file and entitlement, and deliver through private links. A correction creates a separate version. Follow the [payment](../PAYMENT_AND_TRANSACTION_STANDARDS.md), [security](../SECURITY_AND_RELIABILITY.md) and [QA](../TESTING_AND_QA_STANDARDS.md) standards. No deployment or migration is included in this specification.
