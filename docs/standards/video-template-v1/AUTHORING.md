# Premiere Pro handoff checklist

Use this for each new Vizha wedding film. Keep the Premiere master and a full-quality approved sample in your private project folder. Prepare the upload in a separate folder. This is an authoring checklist for [specification 1.0.0](README.md). The [admin importer](OPERATIONS.md) accepts prepared ZIPs. A Premiere project still needs an export step.

## Before editing

- [ ] Create [template.json](schemas/template.schema.json), [fields.json](schemas/fields.schema.json) and [timeline.json](schemas/timeline.schema.json) in your private authoring directory. Set the template key, revision, frame count and frame rate. For advanced motion add [motion.json](schemas/motion.schema.json).
- [ ] List the answers you need once. For example, `couple.groom` feeds both `opening.groom` and `closing.groom`. Use a different layer ID for each appearance.
- [ ] Plan for long names and full venue names. Choose faces cleared for the intended use and check every language you intend to offer. Pick a minimum readable size.
- [ ] Separate fixed visuals, editable titles and the audio mix on your timeline. Mark shots and name each editable graphic with its layer ID. Preserve editable design sources even for text appearing inside objects.

## During the edit

- [ ] Keep an editable row for every visible piece of wording, including headings, conjunctions, family lines, dates, initials and closing text. Group connected letters in one shaped line. Customers can replace any character in that line.
- [ ] Record start, fully readable frame, last hold boundary and exclusive end as absolute frame numbers from zero. Record font, size, tracking, colour, position, width and motion. Use the field ID to link repeated values. Enable occurrence overrides where appropriate.
- [ ] New designs can use `still`, `fade`, `rise` and `focus`. Bake complex fixed effects into the clean footage. For editable text behind a moving object, an engraving or other custom motion, flag the effect for engine support and visual testing before offering it for sale.
- [ ] Preview the shortest and longest names, diacritics, optional blank values and dates. Check the ending independently. For advanced choreography see [animation tracks](README.md#4-timeline-and-animation).

## Before handoff

- [ ] Save the reference movie with all sample wording visible for comparison. Export the private silent clean background at 1080 × 1920 with every replaceable element disabled. Play it through once to find any text left behind.
- [ ] Export a watermarked 540 × 960 clean proxy from that same background. Use identical frame rate, length and cut positions. Add the sample thumbnail, permitted fonts and any cleared separate audio mix.
- [ ] Complete the three JSON files and run the [validation and proof checklist](README.md#5-preview-and-publication-gates). Confirm no empty placeholder files, order data, workstation paths, scripts or private project files are in the upload.
- [ ] Package from inside the export folder so the three JSON files sit directly at the ZIP root. Keep the separate master, approved reference film, rights records and revision history. Treat the ZIP as a candidate until the website has validated it and a reviewer has signed off.

A Premiere project, a desktop editor folder and a finished MP4 each serve a different purpose. The form comes from `fields.json` and the on-screen result comes from `timeline.json` plus the media and renderer profile.
