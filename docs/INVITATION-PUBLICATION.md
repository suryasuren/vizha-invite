# Invitation source and publication

New admin uploads now have a **Prepare template → Review & publish** workflow. See [admin preparation and publication](../admin/README.md) for supported PSD features, source privacy and activation. The operator procedure below remains relevant for complex source exports and historical first-product setup.

The active Staging product is `VI-01-0001` (Digital E Invitation, Wedding).
Its existing database UUID and numeric editor ID `1` are preserved. The public
business code and default SKU are `VI-01-0001` and `VI-01-0001-DIGITAL`.
Pricing, category membership, availability, artwork and editable page content
come from PostgreSQL. There is no bundled template fallback in application code.

## Product code meaning

The permanent naming format is `VI-TT-NNNN`:

| Segment | Meaning                           |
| ------- | --------------------------------- |
| `VI`    | Vizha Invite                      |
| `01`    | Digital E Invitation product type |
| `0001`  | Four-digit invitation code        |

The next digital invitations are `VI-01-0002`, `VI-01-0003`, and so on.
Wedding, engagement and other categories do not change the `01` product-type
segment. Other product-type numbers are not yet assigned.

Use the same product code for its catalogue identity, PSD filename and storage
organization. Preserve it when revising artwork or changing categories; immutable
asset hashes distinguish revisions. Keep internal UUIDs separate and never reuse
a retired invitation code. New code allocation belongs in the backend with
database uniqueness and concurrency protection, not a browser-side count.

## Stored files

- The selected `VI-01-0001.psd` contains Cover and Details artboards, each
  1440 × 1920 pixels. Its SHA-256 is
  `379f64828cc31eea62be37898fa8763a42e5772a2a9d6527abb0b5a96ad4a66c`.
- The original is 97,234,291 bytes. Supabase Free permits files up to 50 MB,
  so the exact original is stored inside a lossless ZIP (41,207,994 bytes) in
  **private** `catalogue-source-private`. Extracting it restores the original PSD
  byte for byte. No layers are flattened in this master. The source archive
  locator and both checksums are recorded in `product_template_revisions`.
- Derived WebP artwork, WOFF2 fonts and template JSON are in
  `catalogue-assets-public`, addressed by SHA-256. These assets must be readable
  by the browser to display and edit an invitation; the private PSD is never
  served to storefront users. Catalogue APIs omit source archive metadata.

See [Supabase file limits](https://supabase.com/docs/guides/storage/uploads/file-limits)
and [resumable uploads](https://supabase.com/docs/guides/storage/uploads/resumable-uploads).

## Replacing artwork

1. Export the approved PSD's visible layers and native text geometry through
   Photoshop into an operator-only directory under `.local/catalogue/`.
   Keep the Cover and Details artboard names. Check both full-page PNG exports.
2. Run `npm run backend:catalogue:build-assets -- <export-directory>`.
   The builder sorts the pages explicitly, preserves text as editable layers,
   and creates web assets beside the exports, outside `public`.
3. Run `npm run backend:migrate` in Staging.
4. Run `npm run backend:catalogue:publish -- <VI-01-0001.psd-path> <web-directory>`.
   This command is intentionally restricted to the configured Staging project.
   It validates database identity, archives/verifies the exact source, uses
   resumable uploads for the large archive, checks every uploaded object's
   checksum, and verifies the source is not publicly downloadable.
5. Only after all objects pass verification does one transaction insert immutable
   template revisions, register compatibility URLs, and switch the active product.
   A failed transaction leaves the previous catalogue publication intact.
6. Check both preview pages, personalization, restored carts, and full-resolution
   exports including both QR codes. Never remove objects still referenced by
   saved documents or orders.

The publication command is an operator tool for this first product; new product
onboarding needs its own validated source-to-field mapping. It is not a customer
upload endpoint. Storage secrets stay server-side and outside git.

## Existing customer invitations

The previous template remains an immutable `legacy-v1` database revision.
New quick-editor saves include the complete personalized document; Studio saves
already do. Existing wording-only carts resolve against the old revision before
being edited or saved. This prevents a new catalogue design from changing a
customer's names, wording, positions or type sizes.

Old `/assets/invitations/invitation-0001/...` URLs resolve through database
aliases to archived immutable Storage objects. The old product cover URL is
also mapped. The bundled files have been removed from `public`. Test fixtures
are separate and are never imported by application code. Historical order
records and financial snapshots are not deleted or rewritten.

Application database credentials can read template revisions and asset aliases
but cannot create, update or delete them. Anonymous/Supabase client roles have
no table access. Production publication is deliberately not performed by this
Staging tool.

## Checks

- Unit and isolated PostgreSQL tests cover wording, QR links, ownership, template
  replacement, immutable revisions, and omission of private source metadata.
- Browser regression tests use an isolated local database and fixture asset
  interception; they do not create customers in hosted Staging.
- Read-only browser checks of hosted Staging data use the local website and
  verify desktop/mobile preview pages, artwork loading and editable fields.
- The export worker accepts only local shared assets, data images and
  checksum-verified object URLs recorded for the product. It never requests
  arbitrary external URLs or private source archives.
