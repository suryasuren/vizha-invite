# Vizha Invites design direction

## Botanical invitation studio

The user-selected Knots theme is carried into Vizha while retaining its brand, six-language previews and existing artwork. Warm ivory, maroon, champagne accents, editorial serif headings and quiet image mounts give the actual invitation designs the visual emphasis. The hero shows two clickable invitations from the imported collection.

## Shared system

- Canvas `#faf7f2`, surface `#fffdfa`, ink `#30232a`, action `#681f35`, footer `#4f1c2d`, supporting text `#6e5d62`, dividers `#e8ddd5`, gold `#c49b50`.
- Cormorant Garamond for editorial headings; locally hosted Manrope for controls and body copy. Per-design invitation typography remains in `assets/invitation-typography.js`.
- One shared `assets/storefront.css` loads after each page's functional styles. It owns the storefront, dialogs and account/auth theme.
- Maximum content width 1280px. Four artwork columns at desktop, three at tablet, two on mobile. The mobile hero stacks text and artwork.
- Original product IDs, prices, routes, filter controls, dialog semantics and browser storage keys are preserved. New digital designs use IDs 2001–2009 and the `botanical-studio` collection.
- All invitation backgrounds remain separate from their six-language HTML wording. Do not flatten the live preview into its thumbnail.
- Interactive targets are at least 44px. Focus rings and reduced-motion support are retained. The login and account pages continue to clearly disclose their demo status.

## Assets and upkeep

Nine original vector backgrounds and nine default-language rendered thumbnails are adapted from Knots Invitation Studio. Existing 40 designs remain available. Attribution/provenance is recorded in `assets/sources.json`. The original cultural artwork retains its own colours, independent of the maroon UI theme.

After catalogue metadata changes run `npm run render:catalogue` then `npm run build`. For wording or typography changes, also regenerate the corresponding card thumbnails from the live preview so catalogue images and preview content agree.

## Verification

Review desktop, tablet and mobile captures. Exercise catalogue theme/language filters, favourite persistence, account links, preview keyboard tabs and demo login. Check all new designs in English, Tamil, Telugu, Kannada, Malayalam and Hindi for clipping and missing artwork. The implementation follows the requested Astra/reference-based redesign workflow; the explicit Knots design takes precedence over conflicting generic style rules.

## Full reference composition

The Knots homepage layout is now carried over as well as its palette: 594px editorial hero with overlapping real invitation previews; a full-width benefit strip; six occasion links; the eight existing featured products; four format panels; a two-column explanation; design-search banner; and a compact four-column footer. The catalogue shares its updated header, search access and footer.

The page layout is isolated in `assets/knots-layout.css` using `knots-` class names to preserve the existing dialog and language-preview styles. All links resolve to working local routes, filters, search or accurate availability dialogs. Printed/video/web descriptions do not claim ordering or production features exist.

Desktop, tablet and mobile screenshots and link checks were performed. The hero stacks on mobile, occasions use two columns, format panels use two columns (one on very narrow screens), and the footer reflows without horizontal scrolling.

## Confirmed screenshot palette

Use the earlier Vizha maroon-and-ivory screenshot supplied by the user. The full Knots layout remains; warm cream surfaces, burgundy actions, softly tinted card frames and a deep-maroon footer replace the interim green and lavender themes. Invitation artwork retains its individual colours. Keep the high-contrast ivory footer text and gold section labels.

## Invitation editing studio

The studio answers “How will my invitation look with my own words and arrangement?” with the invitation itself as the largest object. Its warm paper-coloured frame, Vizha wordmark, maroon selection outlines and locally hosted typography retain the storefront identity. A 244px layers/add-elements panel, flexible canvas and 272px properties panel form a quiet work surface. On mobile the canvas comes first, followed by properties and the layer library. The third-party reference informs the editing workflow rather than its branding or visual details.

Text and artwork are document layers; the watermark is a separate protected presentation layer. The original multilingual template is measured only after its fonts load so initial wording and layout carry over accurately. Editable vector pieces come from the bundled SVGs. Raster illustrations are explicitly identified as a single artwork layer. Uploaded raster images remain local. Do not imply that individual objects within those flattened images can be edited independently, or that a browser watermark prevents screenshots.

The shared `assets/studio-document.js` renderer keeps studio and storefront previews consistent. Changes save by design and language; unavailable/full storage must remain visibly unsaved. Browser validation lives in `ui-checks/studio/verify.mjs`, with desktop, tablet, mobile, vector and dark-design captures alongside it.
