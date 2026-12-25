# Jasmine Walk reference mapping

This metadata-only example describes the original default sample. The private Desktop master, edited orders, music and media remain outside the repository. The proposed revision number belongs to this example. No upload, catalogue identifier or publication has been created.

| Reference                 | Details                                                                                               |
| ------------------------- | ----------------------------------------------------------------------------------------------------- |
| [Manifest](template.json) | 1080 × 1920, 24 fps, 1,161 frames, 48.375 seconds, English sample                                     |
| [Form](fields.json)       | 21 answers in five groups, including an optional wedding time                                         |
| [Timeline](timeline.json) | Nine footage markers, 27 title lines and three pendant characters. All 30 accept occurrence overrides |

## How the original editor maps to the form

The left column lists keys from the original `Text Editor/Fields.json`. These are historical identifiers. Use the stable layer IDs in new work. Some original motion starts differ from the numeric keys. The timeline uses the choreography’s actual boundaries, including titles that span cuts.

| Editor section  | Original keys          | Layer IDs in order                                               |
| --------------- | ---------------------- | ---------------------------------------------------------------- |
| Opening         | 6, 24                  | `opening.heading`, `opening.date`                                |
| Couple          | 88, 94, 98             | `opening.groom`, `opening.join`, `opening.bride`                 |
| Blessing        | 176, 182               | `blessing.first`, `blessing.second`                              |
| Invitation      | 268, 271               | `invitation.first`, `invitation.second`                          |
| Groom’s family  | 353, 359               | `family.groomname`, `family.groom`                               |
| Bride’s family  | 443, 447               | `family.bridename`, `family.bride`                               |
| Wedding         | 606, 612, 622          | `wedding.heading`, `wedding.date`, `wedding.day`                 |
| Pendant         | left, middle, right    | `pendant.left`, `pendant.middle`, `pendant.right`                |
| Wedding venue   | 713, 719               | `wedding.venue`, `wedding.location`                              |
| Reception       | 803, 808, 814          | `reception.heading`, `reception.date`, `reception.time`          |
| Reception venue | 893, 897               | `reception.venue`, `reception.city`                              |
| Closing         | 1035, 1041, 1045, 1066 | `closing.groom`, `closing.join`, `closing.bride`, `closing.date` |

Changing `couple.groom` to Arun updates the opening, family line, pendant A and closing. To display “Dr Arun” only at the end, store `{"closing.groom":"Dr Arun"}` in the order’s overrides. Deleting that key restores the link. An empty string hides that occurrence. To import an older independent edit, compare each original literal with its resolved value and preserve every difference, including cleared strings, as an override.

## What must happen before this film can be sold online

- **Clean assets.** The existing film and picture-only export already contain text. Produce a clean background and watermarked proxy from the master with all lettering and pendant marks removed. Keep the existing cut timing. The paths in the manifest describe the intended exports.
- **Fonts and music.** The desktop renderer references macOS faces including Baskerville, Athelas, Bodoni 72, Snell Roundhand and Optima. Verify the intended distribution and rendering permissions, actual files, face indices and variable weights. Obtain cleared assets or approve replacements with new proofs. Confirm the intended music permissions separately.
- **Motion.** The reserved `jasmine.v1` profile preserves the existing focus reveals and drift, plus `touch`, `clasp`, `arch`, `silk`, `garden`, `lamp`, `pool` and `engrave`. The desktop implementation of these timings, light interactions, foreground occlusion and curves remains the visual reference. The names alone do not reproduce them. A trusted profile implementation is required in both preview and export. The closing hold extends to the film boundary with no visible fade-out.
- **Engraving.** Frames 696 through 739 use coordinates local to the 370 × 370 engraving surface. Both initials follow the moving pendant and the centre mark is independent. The profile maps the surface to the moving object, applies relief, blur, occlusion and light, and uses the engraved face at 66 px for a centre symbol other than the 72 px Pinyon ampersand. The colour in the example is a base reference. Flat screen text would fail the proof.
- **Acceptance.** Compare the approved sample and alternate renders against all 30 placements and the [publication gates](../README.md#5-preview-and-publication-gates). Until those visual tests pass, preserve the current desktop workflow. No custom renderer code belongs in the uploaded ZIP.
