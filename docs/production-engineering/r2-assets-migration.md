# Cloudflare R2 asset cutover

The application cutover, bundled-file cleanup and isolated staging acceptance completed on 2026-11-19. Runtime revision `2b83a51ac8ae7d0830c94cfed2fe91e94310a0e1` is deployed at https://vizha-readiness-1a7b6313.netlify.app (deployment `6afefeeafc887f681c78b0f3`). The product site's deployment was not changed. Detailed results are in [r2-cutover-evidence.json](r2-cutover-evidence.json).

## Storage and delivery

- `vizha-assets-staging`: immutable website images and font copies, served through `assets.vizhainvites.com` with minimum TLS 1.2. Read-only public CORS supports GET/HEAD. The development URL is disabled.
- `vizha-sources-staging`: private design sources and references. No custom domain or public development URL. Original paths, object keys, byte counts and SHA-256 values are retained in [r2-source-archive.json](r2-source-archive.json).
- 233 image files now load through the existing `/assets/...` route. Its checked-in manifest pins each R2 object and checksum. No arbitrary upstream URL, client cookie, credential or redirect is forwarded. Unknown paths retain the existing invitation-alias behavior.
- Images retain their original bytes and URLs. Responses support ETag validation and browser/CDN caching; Netlify Durable cache hits were verified. Upstream errors and corrupted objects return a non-cacheable 503 rather than broken or substituted artwork.
- 56 shared WOFF2 fonts remain bundled for offline rendering and stable typography. Stylesheets, licensing and application files remain local. Published invitation layers and private PSD archives already hosted in Supabase retain their immutable references.
- The export renderer resolves manifest-listed shared images through the same checksum-verified R2 reader. Existing database artwork allowlists remain unchanged.

## Acceptance

- 233/233 images pass hosted status, provenance, byte count, SHA-256 and MIME checks at their original staging URLs.
- Eight desktop/mobile home, catalogue, help and studio checks pass with no browser errors, broken images or dimension changes. Seven screenshots are pixel-exact. Desktop home has browser rasterization differences only: zero differences at pixelmatch threshold 0.1; source bytes, layout and UI code are unchanged.
- Both 1440×1920 export pages, including a migrated image at native resolution, are byte-identical to baseline.
- 179/179 local unit tests pass. The full clean Ubuntu/Node 22 backend CI run passes, including database tests, production browser journeys and backend HTTP suites. Security and OpenAPI CI pass. Type checking and focused ESLint pass. This is not a claim of overall product release readiness.
- One private source was restored from R2 and independently checksum verified.
- 462 bundled files were removed: 233 images and 229 private sources, totaling 253,508,249 bytes (241.8 MiB). The generated static deployment fell from 56,786,599 to 7,162,033 bytes: **87.39% smaller**. Git history was not rewritten.

## Operator tools and restoration

Install the isolated operator dependencies with `npm ci --prefix scripts/assets --ignore-scripts`. They do not change application dependencies.

- `node scripts/assets/inventory.mjs`: inventory current local assets; no uploads or deletions.
- `node scripts/assets/migrate.mjs --upload-staging`: upload current inventory to the two fixed staging buckets with conditional object creation and download/checksum verification.
- `node scripts/assets/verify-public.mjs`: verify all manifest-listed images plus retained local media through the R2 hostname, including MIME, CORS and immutable caching.
- `node scripts/assets/restore.mjs 'design-assets/path/from/archive.json'`: restore an exact private source path. Multiple explicit paths are supported. The command verifies SHA-256, rejects directory symlinks, writes with restrictive permissions and never overwrites an existing file.
- `node scripts/assets/upload.mjs --upload-staging 'design-assets/source.psd'`: upload a private source in sequential 8 MiB parts. Repeating this command resumes the matching checkpoint and verifies acknowledged remote chunks before skipping them. Progress reaches 100% only after complete-object SHA-256 readback. This is an operator command, separate from customer photo saving.
- `node scripts/assets/upload.mjs --abort-staging 'design-assets/source.psd'`: abort that source's unfinished multipart upload. It does not delete committed objects or local source files.

Multipart checkpoints and per-source locks live in ignored `.local/assets/uploads/` with private permissions. Ctrl-C retains resumable state and releases the lock. After a forced process kill, inspect the lock's recorded PID and remove only that lock after confirming its process has stopped. A changed source is rejected rather than merged with a previous upload. SDK requests and full-object readback each have a 120-second deadline; a slow connection may require another explicit resume. The 2 GiB size guard is a safety ceiling, not a measured upload-time guarantee.

A real 17 MiB generated fixture was interrupted after its first 8 MiB acknowledgement, then resumed with one existing and two new parts. Full SHA-256 verification and private-access denial passed; the generated object and incomplete upload were removed. Ten focused multipart tests additionally cover lost part/completion acknowledgements, expiry, changed content, corrupt remote parts, cancellation, checkpoint failure, conflicting completion, duplicate part identities and unsafe source paths. Customer acceptance remains separate and covers the editor as documented in [customer-photo-storage.json](customer-photo-storage.json).

Private credentials belong only in ignored `.local/assets/r2-credentials.json` with mode 0600. The initial operator token expires after 24 hours; obtain fresh bucket-scoped access when needed. Browser and application runtime delivery require no R2 credentials. Preserve the private bucket and archive manifest. Restored source files are operator inputs; do not recommit large originals without a specific need.

For rollback, restore the retained previous staging deployment `6afee379a08c6187ab93c844`, which contains the prior bundled artwork. Keep immutable R2 objects referenced by existing manifests. Adding or changing an image requires uploading and verifying its new content-addressed object, updating the manifest, checking the caller/export behavior and removing the redundant local image only after verification.

## Approved DNS connection

The owner approved replacing Hostinger nameservers with `malcolm.ns.cloudflare.com` and `ophelia.ns.cloudflare.com`; registration remains at Hostinger. Both 1.1.1.1 and 8.8.8.8 returned the new delegation and all six original website/email values (12/12 checks). Apex and www HTTPS returned 200. No test email was sent.

The existing A record (`2.57.91.91`), www CNAME, staging DKIM, staging SPF, return-path MX and tracking CNAME were preserved as DNS-only records. The automatic scan missed the four email records, which were imported from the inspected Hostinger table. Website TTL is Cloudflare Auto; email TTLs remain 3600. No DS record was present at change time. The original record snapshot is retained privately at `.local/assets/hostinger-dns-before.json`.

Historical storage-only setup evidence is in [r2-storage-evidence.json](r2-storage-evidence.json). The current application acceptance is in [r2-cutover-evidence.json](r2-cutover-evidence.json). This work refreshes affected acceptance evidence without adding unverified completions to the 767-item ledger.
