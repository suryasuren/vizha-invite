# Cloudflare R2 asset migration

Requested by the owner for the project Cloudflare account `53adb7a91d7eea63eade9d192c0d908c`. The owner confirmed R2 subscription activation. This is asset storage setup; the product UI, live checkout and database provider remain unchanged.

## Inventory and destinations

The read-only inventory command is `node scripts/assets/inventory.mjs`. It records byte counts and SHA-256 values without changing files. The generated inventory is private at `.local/assets/r2-inventory.json`.

- `vizha-assets-staging`: public website images and fonts; 289 candidate files, 52,201,898 bytes. Standard storage, automatic Asia Pacific location. Public access is enabled only after upload verification and hostname setup.
- `vizha-sources-staging`: private retained design sources/references; 229 candidate files, 203,883,683 bytes. Standard storage, automatic Asia Pacific location. Never enable public access.
- Existing published invitation artwork/private PSD archives in Supabase remain retained. Migrating these needs a separate inventory of active and historical database references so saved invitations and orders continue to work.
- Application styles/scripts, manifests, licence files and hidden entries are excluded from public media migration. Symlinks are rejected rather than followed outside the inventory roots.

## Cutover requirements

1. Create the two scoped buckets and verify visibility.
2. Use bucket-scoped operator credentials stored in an ignored file with restrictive permissions, never browser code or Git.
3. Upload immutable content-addressed object keys. Verify each downloaded object's bytes against its SHA-256 before accepting migration.
4. Connect a public asset hostname and configure required cache/CORS behaviour. `r2.dev` is for development, not the production asset hostname.
5. Preserve existing asset URLs or update their callers consistently. Review browser CSP, canvas/font CORS and the server renderer's explicit allowlist; do not permit arbitrary remote URLs.
6. Verify desktop/mobile rendering and export parity. Only after successful cutover remove redundant local runtime files and confirm the deployment is smaller. Preserve master files and referenced historical objects.
7. Keep an exact manifest and rollback route. Git history is not rewritten by this migration; deleting tracked files does not erase previous commits.

No repository files or Supabase objects have been removed. No production asset cutover is claimed until the external hostname, access and verification steps pass.

Sources: [R2 activation](https://developers.cloudflare.com/r2/get-started/), [bucket-scoped access](https://developers.cloudflare.com/r2/api/tokens/), [public domains and caching](https://developers.cloudflare.com/r2/buckets/public-buckets/), [pricing](https://developers.cloudflare.com/r2/pricing/).

## Applied DNS connection (2026-11-19)

The owner identified Hostinger as the DNS provider and opened its records page for inspection. The owner approved the exact nameserver switch. Hostinger confirmed the update; Cloudflare Free DNS is now delegated to the assigned nameservers.

| Record | Existing target preserved |
| --- | --- |
| A `@` | `2.57.91.91` |
| CNAME `www` | `vizhainvites.com` |
| TXT `resend._domainkey.staging-mail` | Exact existing public DKIM key |
| CNAME `rsend.staging-mail` | `send.forge.rmta.net` |
| TXT `send.staging-mail` | `v=spf1 include:amazonses.com ~all` |
| MX `send.staging-mail` | Priority 10, `feedback-smtp.ap-northeast-1.amazonses.com` |

All six target values match on direct DNS queries to **both** assigned Cloudflare nameservers: `malcolm.ns.cloudflare.com` and `ophelia.ns.cloudflare.com`. The initial scanner missed all four staging email records; they were imported from the inspected Hostinger table. All records are DNS-only. Website TTL is Cloudflare Auto; imported email TTLs remain 3600 seconds. Public DNS returned no DS record at preparation time. The exact original records are retained at `.local/assets/hostinger-dns-before.json`.

The approved activation replaced `byte.dns-parking.com` and `pixel.dns-parking.com` at Hostinger with the two assigned Cloudflare nameservers. Registration remains at Hostinger. The owner explicitly approved this change of authoritative DNS provider for the whole domain. Keep Hostinger records intact for rollback. Both public resolvers (1.1.1.1 and 8.8.8.8) returned the Cloudflare nameservers and all six original record values (12/12 value checks). HTTPS checks for both the apex and www returned 200. No email was sent. Rollback restores the original two nameservers; propagation is not instantaneous.

`assets.vizhainvites.com` is connected to `vizha-assets-staging`, with minimum TLS 1.2. Read-only CORS allows GET/HEAD for public media, with Range support and exposed ETag/content-size headers. The public development URL stays disabled. The source bucket must retain disabled public development URL and no custom domains. Its private settings were verified in the dashboard.

## Migration execution

Install operator dependencies with `npm ci --prefix scripts/assets --ignore-scripts`. They are isolated from the application package so storage administration does not change runtime dependencies or invalidate unrelated acceptance records.

`node scripts/assets/migrate.mjs --upload-staging` uses the official AWS S3 SDK with the exact account endpoint and two fixed staging buckets. A fresh inventory is generated for each run. Existing objects are downloaded and verified rather than overwritten; new uploads use conditional creation and are downloaded for byte-count/SHA-256 verification. Failures stop the run without deleting local files. The resumable verification report is `.local/assets/r2-verified.json`.

The operator credential is restricted to object read/write in these two buckets, expires after 24 hours, and is stored only in ignored `.local/assets/r2-credentials.json` with mode 0600. No runtime credential has been added. Five focused tests pass, covering inventory isolation, symlink rejection, immutable retries, corrupt downloads and upload failures. The full unit suite passes 176/176 with the localhost socket permission required by its payment-network test. ESLint passes for both new test files. All 518 source files completed authenticated upload/download SHA-256 verification: 289 public media files (52,201,898 bytes) and 229 private source files (203,883,683 bytes). Website routing, bundled assets, Supabase publication assets and Git history remain unchanged; application cutover and repository cleanup are not complete.

Public delivery verification: `node scripts/assets/verify-public.mjs` checks every inventoried public asset through HTTPS for decoded-byte SHA-256, MIME type, immutable caching and CORS. Cloudflare can compress SVG transfer bodies, so compressed Content-Length is not compared with decoded source size. Results are retained in `.local/assets/r2-public-verification.json`.

Public HTTPS verification passed **289/289** files. The storage-only evidence is recorded in `r2-storage-evidence.json`; this does not change the 767-item production-readiness ledger.
