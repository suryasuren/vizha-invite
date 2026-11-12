# Vizha Invites

Studio regression: run `npm run test:studio`. The [test plan](ui-checks/studio/TEST-PLAN.md) maps implemented features to user journeys, success/failure cases and remaining manual checks. The command builds the project, runs eleven suites in temporary browser profiles, and writes [test results](ui-checks/studio/TEST-RESULTS.md) with logs and failure screenshots. No existing customer browser data is used.

An invitation storefront built with HTML, CSS and vanilla JavaScript. The interface uses a maroon and ivory theme, original invitation artwork and locally hosted fonts.

## Run locally

Requires Node.js 18 or newer. No npm dependencies need installing.

```sh
npm run dev
```

Open [localhost:5173](http://localhost:5173).

## Pages

- `/` — Home, with eight featured e-invitations and a **View all** link.
- `/e-invitations.html` — Full collection of 49 designs, with occasion, language and theme filters.
- `/login/` — Login, account creation and code verification UI preview.
- `/account/` — Account and saved-designs UI preview.

Invitation previews support Tamil, Telugu, Kannada, Malayalam, Hindi and English. Each template has individual typography settings. Select **Personalize** or **Continue personalizing** to open the dedicated `/studio/?design=1101&language=ta` workspace. Existing wording drafts carry over. Select a text or artwork layer on the canvas or in Layers; edit wording, font family, size, colour, alignment, spacing, position, dimensions, rotation and opacity. Drag to move, use the corner handle to resize (Shift preserves proportions), or use the numeric controls and arrow keys. Layers can be duplicated, reordered, hidden, locked or deleted, with undo/redo.

**Elements** provides extra text, vector decorations and paper colour. **Photos** accepts PNG/JPG/WebP uploads (up to 5 MB), resizes them locally and keeps a reusable browser upload library (up to 12 photos / 1.5 MB of encoded library data). Photos support rectangle, rounded or circle frames, fill/contain fitting, replacement and proportional resizing. Removing a library photo leaves placed copies intact. **QR code** creates website/RSVP, venue, WhatsApp, UPI or plain-text codes locally, with square/soft-square/dot/horizontal-pill patterns, square/rounded corner frames and centres, and a dark custom colour on white. Codes remain editable after insertion and reload. A four-module white margin, high error correction, square resizing and full opacity are retained; the watermark remains visible. Scan the final composition before sharing, since other elements, size and rotation can affect readability. Bundled vector backgrounds expose their separate artwork pieces; flattened illustrations remain one movable artwork layer because their internal objects are not separate source assets. The repeated Vizha watermark sits outside the editable document and stays on studio and storefront previews. This is a visual watermark, not screenshot prevention.

Studio documents autosave under `vizha-studio-v1:<design>:<language>` in browser storage, including uploaded images, with a separate document for each language. Preview checks the saved composition without leaving the studio; Back to design returns to the original template preview. Collection previews never display saved studio layers or legacy personal wording; Continue personalizing restores the saved studio draft. Storage failures are shown and prevent switching languages while edits cannot be saved. Drafts are not synced to an account; checkout and final downloads are not available. Run `node ui-checks/studio/verify.mjs` against the local server on port 5173 (or set `STUDIO_URL` to another local address) for the browser workflow checks.

The prices currently assigned to the designs are the configured demo values: ₹59, ₹99, ₹149 and ₹249.

## Build

```sh
npm run build
```

The static site is generated in `dist/`. Deploy the contents of that directory to a static host with directory index support. The included development server serves the source files.

## Update the catalogue

Edit `assets/catalogue.json`, then regenerate the static cards and embedded fallback data:

```sh
npm run render:catalogue
npm run build
```

Catalogue rendering requires Python 3.9 or newer. `homeFeaturedIds` controls the eight homepage designs; `featuredIds` controls collection ordering.

## Project structure

- `index.html`, `e-invitations.html` — Home and full collection.
- `app.js`, `styles.css` — Shared storefront behavior and base UI styling.
- `assets/storefront.css` — Current storefront art direction, responsive gallery, collection controls and preview styling.
- `assets/catalogue.json` — Products, artwork references and prices.
- `assets/invitation-preview.js` — Multilingual invitation wording.
- `assets/invitation-typography.js` — Per-template typography.
- `assets/language-preferences.js` — Language preferences and optional state suggestions.
- `assets/vow-and-bloom/` — Invitation artwork and thumbnails.
- `assets/fonts/` — Local fonts and included licenses.
- `assets/location/` — State boundary data and attribution.
- `login/`, `account/` — Customer journey UI previews.
- `scripts/` — Development server, build and catalogue rendering tools. The older asset/font fetching scripts are research utilities and are not required for development or builds.

## Current implementation scope

Browsing, filtering, previews, language switching and browser-based favourites work locally. Authentication and verification are demonstrations: no email is sent and no authenticated session is created. Checkout, payment processing, order fulfilment and invitation personalisation are not connected to a backend.

Local research archives, UI screenshots, build output and environment files are excluded from version control. Font licenses and location-data attribution remain alongside their assets.

## Botanical theme transfer — 21 October 2026

The Knots light theme is adapted to Vizha's existing static stack and identity. Home, catalogue, preview dialogs, login and account use warm ivory, maroon, champagne accents, Cormorant Garamond and Manrope. All 40 earlier designs remain; nine new digital cards are added as the **Botanical studio** theme (IDs 2001–2009).

New cards support all six existing preview languages, favourites and account shortlist links. Original vector backgrounds are `assets/vow-and-bloom/knots-*-airy.svg`; their rendered default-language thumbnails are `knots-*.png`. The preview uses the catalogue's explicit `background` field and `wording` settings. Artwork provenance is recorded in `assets/sources.json`.

This transfer adds the visual theme and designs. Existing authentication, personalisation and payment limitations listed above still apply; the separate Knots application backend has not been transplanted.

### Full Knots page design

The homepage also uses the complete Knots composition: editorial hero, overlapping card previews, collection highlights, six occasion links, featured cards, format browsing, three-step guidance, design-search banner and compact footer. Header search and the footer are shared with the catalogue. `assets/knots-layout.css` owns this layout; the existing shared theme remains in `assets/storefront.css`.

Format links for printed, video and web invitations open availability information. They do not imply those unfinished services are active. All 49 digital designs and the existing six-language previews remain available.

### Confirmed colour palette

The user's screenshot defines the palette: warm ivory `#faf7f2`, maroon actions `#681f35`, deep-maroon footer `#4f1c2d`, champagne/gold accents, and softly tinted rose/ivory card frames. This palette applies across browsing, previews, login and account. The full page layout and all 49 invitation designs remain in place.

QR/photo browser checks: `node ui-checks/studio/media-verify.mjs`. This uses a separate test-only decoder to verify generated codes, including Tamil text and a screenshot of the watermarked preview. Encoder provenance and licensing are in `assets/vendor/README.md`.

## Performance verification and production preview

Run `npm ci` to install pinned verification tools. `npm run build` also emits Brotli/gzip text assets, cache validators and compatible-host security headers. `PORT=5175 npm run preview` serves **dist/** with compression and conditional requests; restart it after a rebuild. Production hosting must provide equivalent compression, HTTPS and headers.

The [performance test instructions](tests/performance/README.md) cover Playwright, Lighthouse, accessibility, responsive behavior, exact screenshots and HTTP checks. The seven `WEB_*.md` reports distinguish verified results, failures and unavailable environments. The current catalogue contains 33 designs; older documentation and some existing studio fixtures refer to retired products.

Web Vitals diagnostics are available at `window.VizhaPerformance.snapshot()`. No telemetry is transmitted by default. See [implementation](WEB_PERFORMANCE_IMPLEMENTATION.md) before configuring a same-origin collector. Live field metrics and physical-device verification are required for release sign-off.
