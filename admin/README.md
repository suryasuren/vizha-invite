# Admin workspace

Start the existing app with `npm run dev`, then open <http://127.0.0.1:5173/admin/login/>. Sign in using an approved admin email and its verification code. No default password is created.

The first and only module is **E Invite Templates**. Select **Add template**, provide a name, INR price, category and a PSD up to 300 MiB, then save. The template appears as a private draft. Search/filter the table and download the original source. Interrupted uploads can be retried in the open dialog or discarded from the library after reopening the page.

## Prepare and publish

1. Choose **Prepare template** on a saved draft. The server verifies every source chunk and checks its whole-file digest. An exact match to a published source reuses its verified editable revision; filenames alone never qualify.
2. For new artwork, the bounded Node child process extracts supported PSD layers into WebP artwork and live text. The source stays private. Preparation errors explain the unsupported font or layer and leave the product as a draft.
3. Choose **Review & publish**. The protected preview uses the same document renderer as the customer editor. Check every page, tick the review confirmation, then choose **Publish invitation**.
4. The server atomically installs an immutable revision, assigns a unique editor ID and activates the existing product. Its assigned product code, name, category and INR price are retained. Repeating a publication request is safe.
5. **View in catalogue** opens the selected category. The template can be previewed, personalized and added to cart at its configured price.

Automatic conversion currently supports single-page, 8-bit RGB PSDs, 200–2400 pixels wide and 200–3200 pixels high, at most 150 visible layers and 80 million layer pixels. It requires live horizontal point text with registered licensed fonts (`src/server/admin/psd-fonts.json`). New artboards, unsupported font/style geometry, masks, clipping, adjustments and live effects are rejected rather than flattened into falsely editable text. Exact-source reuse can preserve previously approved multipage designs. Complex new designs still need the approved export workflow in [invitation publication](../docs/INVITATION-PUBLICATION.md).

Preparation uses one database-wide conversion lock, a 60-second child-process deadline and a 768 MiB JavaScript heap limit. Admin HTTP preparation has a separate 180-second bound; other browser requests retain their 30-second limit. On an interrupted response, refresh the library and retry if it is still a draft. There is no detached worker that silently continues after a server restart.

Migration `013_admin_template_publication.sql` is required. Runtime catalogue write grants stay restricted; the new fixed-search-path publication function performs the final transition. Hosted Node packaging must include the converter and its dependencies from `next.config.ts`, and the host must permit the preparation request duration. Original PSDs remain private; generated image URLs become public only after a revision records them. Retain their private storage objects for purchased documents and delivery rendering.

Runtime code: `../src/features/admin`, `../src/app/admin`, `../src/app/api/admin`, `../src/server/admin`. Configuration, email changes and private hosted storage are documented in [deployment](../docs/PRODUCTION_DEPLOYMENT.md).

## Publication verification — 4 December 2026

- Production build, TypeScript, lint, schema/API checks and changed-file formatting passed.
- 252 unit tests, 87 existing backend regression tests, and six focused admin tests passed in isolated local environments.
- Browser acceptance passed upload retry, prepare, protected editable preview, explicit review confirmation, publish, category/price visibility, anonymous published-artwork access, origin rejection, sign-out and responsive/accessibility checks. Review screenshots were inspected at 1440 and 390 pixels; library checks also include 320, 768 and 1920 pixels.
- Migration 013 was applied to the identity-verified Staging database. The existing `Sample Test PSD` (`VI-01-0013`) was prepared using its exact source match. Its 18 artwork layers and 15 live text layers rendered in a checked screenshot. It remains ready for admin review and publication; its Wedding category and ₹49.00 price are preserved.
- The running local health and admin-login routes returned HTTP 200. No production deployment was performed.
- Dependency audit reported existing `cross-spawn` and `ws` advisories; the parser addition changes only `ag-psd`, `base64-js` and `pako`. Those unrelated dependency updates are not included in this change.

## Earlier upload-module verification — 4 December 2026

- Type checking, lint, API/schema checks and production build passed.
- 249 unit tests and 87 backend tests passed; backend tests used disposable local databases.
- Admin browser flow passed: OTP/wrong-code behavior, access protection, modal focus/Escape, interrupted upload retry, 12-chunk PSD save, filters, byte-identical private download, origin rejection and sign-out.
- Browser captures at 1440/768/390 pixels plus 320/1920 library checks reported no horizontal overflow or automatic WCAG A/AA violations. This is not a full accessibility certification or production performance result.
- Staging migration `011_admin_templates.sql` was applied with database identity verification. The initial admin is configured in ignored local environment settings; OTP sender/recipient configuration was checked without sending mail.
- Full-repository `format:check` reports six untouched files: `checkout-details-dialog.css`, `studio-document-model.js`, `studio-export.js`, `loading-skeleton.js`, `style-bundles.json`, and `tests/performance/audit.mjs`. New admin files pass formatting checks.
- Generated browser evidence is in ignored `performance-results/admin/`; the design review is in `.taste-skill/admin/review.md`.

Hosted storage credentials, bucket privacy and actual mail delivery remain deployment checks. No production deployment was performed.

## Module configuration

1. Use the existing application/migration database credentials and verified deployment identity. Apply `npm run backend:migrate` to the intended Staging environment before serving this release. Production uses the existing explicit production-release guard.
2. Set `STAGING_ADMIN_EMAILS` or `PRODUCTION_ADMIN_EMAILS` to the approved comma-separated addresses. Restart processes after environment changes. An empty value denies all admin access. Local configuration currently contains the user-requested initial account; it is intentionally not committed.
3. Keep the existing authentication origin, sender, secret and database configuration. Staging OTP delivery also requires the configured email recipient allowlist. No admin password is required.
4. For hosted PSD storage, configure the environment-prefixed `ADMIN_STORAGE_BUCKET`, `ADMIN_STORAGE_ENDPOINT`, `ADMIN_STORAGE_REGION`, `ADMIN_STORAGE_ACCESS_KEY_ID` and `ADMIN_STORAGE_SECRET_ACCESS_KEY`. The endpoint must use HTTPS. The bucket must be private and the credentials scoped to it. Production must use separate resources.
5. Loopback Staging without a bucket uses `.local/private-template-files`. Back it up with database metadata. This fallback is disabled on Netlify and non-loopback environments. Do not switch storage for existing records without a verified migration.
6. Run the checks in [application QA standards](../docs/TESTING_AND_QA_STANDARDS.md), build through the existing Next.js/Netlify adapter, and deploy only when requested. Verify login, access denial, upload, list and download against the deployed artifact.

Open `/admin/login/` for sign-in and `/admin/` for the template library. To change to the official email, replace the old address in the correct server allowlist and restart. Ensure the new address can receive OTP mail before removing the old one.
