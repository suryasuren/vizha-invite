# Admin workspace

Start the existing app with `npm run dev`, then open <http://127.0.0.1:5173/admin/login/>. Sign in using an approved admin email and its verification code. No default password is created.

Open **E Invite Templates** at `/admin/` to browse, search and filter designs. With Upload access, choose **Add template**, enter the name, INR price and category, and select a PSD up to 300 MiB. Saving creates a private draft. Retry in the dialog or select the same PSD after a refresh to resume your own upload. The file digest identifies saved parts. Closing the dialog preserves progress. **Discard upload** applies to unfinished work. Only owners can download original PSDs or confirm **Delete template** on a saved draft.

In **Video Template**, upload a [prepared ZIP](standards/video-template-v1/AUTHORING.md) with a title and price. Open **Preview** on a ready draft and select a field to see changes in the film. Choose **Render preview** to save a watermarked proof. Use **Card clip** to set the start and duration of the 5–10 second excerpt. Check it with **Play clip**, then **Save clip**. Publishers can also adjust this on a published listing. Select **Review & publish** to choose a category and cover, confirm rights and publish the unwatermarked 720 × 1280 clip and the full watermarked customer editor to `/video-invitations/`. Only owners can unpublish. See [video operations](standards/video-template-v1/OPERATIONS.md) for separate reviewer and publisher steps, live editing and worker setup. **Web Invite Template** remains a placeholder.

## Orders

Workspace owners can open **Orders** at `/admin/orders/`. The list shows ten orders per page, newest first. Search by name, email, phone, order ID, receipt, payment ID, invitation code or design name. **Invitation Time** is the order placement date and time in IST. For a multi-invitation order, the first code appears with the count of additional invitations. Choose **View details** in the Action column to see the customer, each invitation’s delivery status and a payment summary. Open **More details** for contact information, the payment breakdown, reference numbers and delivery attempts. Refresh to check for changes.

- Type counts follow the date, search, payment status and mode filters. An order with both types appears in both tabs and counts once under **All**.
- Each period includes today in India and uses the order placement date. Its count reflects the other filters. Choose **Live** to exclude test purchases.
- For refunded orders, **More details** shows the amount before refunds under **Paid** and the remaining amount under **Net paid**. A test payment represents a simulation.
- **Delivered** means the recipient’s mail server accepted the message. Inbox placement and reading are unknown. **Unconfirmed** means no verified outcome is available. **Delayed** means Resend is retrying. **Not delivered** means Resend reported a bounce, suppression or send failure. **Not sent** indicates a paid order with no delivery job. Check each invitation under **View details** for mixed orders and **More details** for the event time in IST.

The read-only `POST /api/admin/orders/` endpoint keeps customer searches out of URLs. It validates the owner session and origin for every request. It returns counts and up to ten orders from the same database snapshot, without invitation wording or artwork. No changes to orders, payments or delivery jobs are available here.

Archived orders are excluded from both Admin Orders and customer history, including searches, totals and recent orders. The private `order-history-archive` store maps internal order IDs to a batch ID. To restore a batch, remove only its archive markers in the same environment. Payments, invoices, refunds and delivery jobs remain intact.

### Email delivery confirmation

1. Deploy the web app with the delivery endpoint. In [Resend Webhooks](https://resend.com/webhooks), add the public HTTPS endpoint for the matching sending environment. For staging use `https://staging.vizhainvites.com/api/delivery/webhook/` including the trailing slash.
2. Select `email.delivered`, `email.delivery_delayed`, `email.bounced`, `email.failed` and `email.suppressed`. Save that endpoint’s signing secret in the web service as `STAGING_RESEND_WEBHOOK_SECRET` or `PRODUCTION_RESEND_WEBHOOK_SECRET`. Keep secrets separate. Restart the service with its updated configuration. The sender key stays on the worker.
3. Verify a legitimate test delivery on staging. Confirm the webhook received HTTP 200, then refresh Orders and check the corresponding invitation. Older messages remain unconfirmed unless a matching signed outcome arrives. Never send another invitation solely to update a status.

The endpoint verifies the [Resend signature](https://resend.com/docs/webhooks/verify-webhooks-requests) over the raw body. The existing private PostgreSQL object store retains one status and event time per hashed message ID and recipient pair. Only matching accepted jobs use these outcomes. A notification may arrive before the send acknowledgement. Repeated events do not create extra rows or delivery attempts. The endpoint does not store raw events or mutate the send queue. If disabled, existing confirmations remain available and new events return HTTP 503.

## Role Management

Configured owners can open **Role Management** at `/admin/roles/` in the sidebar, choose **Invite member**, enter an email and select any combination of permissions. Leave all boxes clear for read-only access. Use **Edit access** to change permissions or the member menu to remove access. Changes affect the next server request, including for an existing session. Reload an open workspace to refresh its controls.

| Access          | Allowed actions                                                                                                                                        |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Read (included) | Browse the library, search, filter and see thumbnails                                                                                                  |
| Upload          | Create, resume and discard personal uploads, save drafts and prepare previews                                                                          |
| Review          | Inspect prepared invitations, request translations, edit wording and approve or withdraw translations                                                  |
| Publish         | Inspect previews and publish prepared templates with approved translations                                                                             |
| Owner           | All of the above, role management, original PSD downloads, saved draft deletion, catalogue removal and restoration, and existing Staging payment tools |

The server checks the verified email for every admin request. A grant is effective immediately for that address, independent of mail delivery. An existing verified session can use it. Invitations contain only the configured admin sign-in URL. Forwarding the message grants no access. Hosted environments use the configured email provider. If delivery is uncertain, check the member list before using **Resend invitation**. Local sites save access without sending a loopback URL. To enable other recipients, set `STAGING_EMAIL_FROM` to a sender on a domain verified in Resend. A saved member grant authorizes invitations and admin sign-in codes for that address. Customer sign-in and other staging email still use `STAGING_EMAIL_ALLOWLIST`.

Apply migration 019 with the standard migration runner after an encrypted backup and isolated restore rehearsal. Keep the additive tables during application rollback. Older builds recognize configured owners only. Membership changes and resend requests are recorded in `admin_access_events`. Only environment configuration can establish owners. Removing all configured owners also disables member access. Review grants when changing owners.

## Upload validation and operations

- Apply forward migration 018 after an encrypted backup and isolated restore rehearsal. Deploy the matching app and refresh open admin tabs. Existing drafts and published records retain their status. Uploads started before migration 018 lack a browser digest and must be discarded and restarted. Treat old clients as incompatible with new uploads. During rollback keep the code ledger, disable admin writes and retain the new schema until a compatible app is running.
- The server compares each private part and the full stored SHA-256 digest with the original. It scans before parsing, then checks PSD metadata, composite and layer channel data in a bounded child process. Unsupported documents may need to be re-saved in Photoshop. This check does not establish editability or replace preparation. Exact duplicates of saved sources and archived revisions are refused, including renamed files. Previously saved duplicates are preserved.
- Install ClamAV on the application host. Put `clamscan` on the server PATH and keep official definitions current with FreshClam. Use the system database or set `ADMIN_CLAMAV_DATABASE` to the definitions directory. Local staging can use `.local/clamav`. Missing scanner or definitions prevent starting an upload. Scan errors, detections and signatures older than three days prevent completion. Never put the isolated test fixture on a server PATH. Check actual memory, CPU, temporary disk and reverse proxy limits with large PSDs before opening uploads. Browser verification has a 245-second deadline. If a save response is lost, refresh the library before retrying.
- With `VIZHA_SCHEDULER=true`, every 15 minutes the server expires up to ten unfinished uploads inactive for seven days and retries private file cleanup. Only the matching storage configuration is processed. A sleeping server delays cleanup. Monitor `admin.template.cleanup_failed`, unresolved cleanup records and storage configuration changes. Retain upload IDs and issued codes permanently to prevent reuse.
- Run `node --import tsx scripts/operations/check-template-privacy.ts` with the target environment and its operator-only `STAGING_R2_AUDIT_TOKEN` or `PRODUCTION_R2_AUDIT_TOKEN` for Cloudflare read access. Check that the direct API denies an anonymous request, r2.dev is disabled and there are no custom domains. Review Worker bindings and bucket-scoped permissions independently. Never expose PSDs on the public asset origin.
- For an old staging source that still refers to local storage, recover the original from a trusted private backup. Run `node --import tsx scripts/operations/restore-template-source.ts VI-01-0013 /private/path/original.psd --check`. After approval and backup use `--apply` with the same inputs. This refuses local artwork dependencies, validates the recorded parts and full digest and scans the source. It writes immutable objects, verifies them before switching the reference and checks private downloads. A failed transfer leaves the old reference in place and an identical retry can reuse the matching objects. Never use a screenshot or preview as a replacement source.
- Run `npm run test:admin` and `npm run test:admin:browser` with disposable databases. These use a deterministic test scanner by default. Set `VIZHA_REAL_CLAMAV=true` for local real-engine verification, including the harmless antivirus test file in the backend suite.

## Prepare and publish

1. Choose **Prepare template** on a saved draft. The server verifies every source chunk and checks its whole-file digest. An exact match to a published source reuses its verified editable revision; filenames alone never qualify.
2. For new artwork, the bounded Node child process extracts supported PSD layers into WebP artwork and live text. The source stays private. Preparation errors explain the unsupported font or layer and leave the product as a draft.
3. Choose **Review & publish**. The protected preview uses the same document renderer as the customer editor. Check every page, tick the review confirmation, then choose **Publish invitation**.
4. The server atomically installs an immutable revision, assigns a unique editor ID and activates the existing product. Its assigned product code, name, category and INR price are retained. Repeating a publication request is safe.
5. **View in catalogue** opens the selected category. The template can be previewed, personalized and added to cart at its configured price.

Automatic conversion currently supports single-page, 8-bit RGB PSDs, 200–2400 pixels wide and 200–3200 pixels high, at most 150 visible layers and 80 million layer pixels. It requires live horizontal point text with registered licensed fonts (`src/server/admin/psd-fonts.json`). New artboards, unsupported font/style geometry, masks, clipping, adjustments and live effects are rejected rather than flattened into falsely editable text. Exact-source reuse can preserve previously approved multipage designs. Complex new designs still need the approved export workflow in [invitation publication](INVITATION-PUBLICATION.md).

Preparation uses one database-wide conversion lock, a 60-second child-process deadline and a 768 MiB JavaScript heap limit. Admin HTTP preparation has a separate 180-second bound; other admin deadlines depend on the operation. On an interrupted response, refresh the library and retry if it is still a draft. There is no detached worker that silently continues after a server restart.

Migration `013_admin_template_publication.sql` is required. Runtime catalogue write grants stay restricted; the new fixed-search-path publication function performs the final transition. Hosted Node packaging must include the converter and its dependencies from `next.config.ts`, and the host must permit the preparation request duration. Original PSDs remain private; generated image URLs become public only after a revision records them. Retain their private storage objects for purchased documents and delivery rendering.

Runtime code: `src/features/admin`, `src/app/admin`, `src/app/api/admin`, `src/server/admin`. Configuration, email changes and private hosted storage are documented in [deployment](PRODUCTION_DEPLOYMENT.md).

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
- Generated browser evidence is in ignored `performance-results/admin/`. The [original design review](https://github.com/suryasuren/vizha-invite/blob/94deb1324b4d92482a530fd6428b418c7861c36f/.taste-skill/admin/review.md) is preserved in Git history.

Hosted storage credentials, bucket privacy and actual mail delivery remain deployment checks. No production deployment was performed.

## Module configuration

1. Use the existing application/migration database credentials and verified deployment identity. Apply `npm run backend:migrate` to the intended Staging environment before serving this release. Production uses the existing explicit production-release guard.
2. Set `STAGING_ADMIN_EMAILS` or `PRODUCTION_ADMIN_EMAILS` to the approved comma-separated owner addresses. Restart processes after environment changes. An empty value denies all admin access. Local configuration currently contains the user-requested initial account; it is intentionally not committed.
3. Keep the existing authentication origin, sender, secret and database configuration. Keep the owner email in the configured staging recipient allowlist. Invited members use the admin sign-in page. No admin password is required.
4. For hosted PSD storage, configure the environment-prefixed `ADMIN_STORAGE_BUCKET`, `ADMIN_STORAGE_ENDPOINT`, `ADMIN_STORAGE_REGION`, `ADMIN_STORAGE_ACCESS_KEY_ID` and `ADMIN_STORAGE_SECRET_ACCESS_KEY`. The endpoint must use HTTPS. The bucket must be private and the credentials scoped to it. Production must use separate resources.
5. Loopback Staging without a bucket uses `.local/private-template-files`. Back it up with database metadata. This fallback is disabled on hosted and non-loopback environments. Do not switch storage for existing records without a verified migration.
6. Run the checks in [application QA standards](standards/TESTING_AND_QA_STANDARDS.md), build with `npm run build`, and deploy only when requested. Verify login, access denial, upload, list and download against the deployed artifact.

To rotate an owner, add the new address to the environment’s owner list, check Staging mail eligibility where relevant and restart. Verify OTP sign-in and owner access before removing the previous address. Restart after the final change.

## Upload verification, 19 December 2026

On the staging branch based on `30a3a36`, the isolated PostgreSQL tests passed with the new migration. The 336 unit tests and 117 backend tests passed. The separate 25-test admin suite passed with the installed ClamAV engine, including a harmless EICAR check. The Chrome test used a disposable database, local private storage and real ClamAV. It verified reload and resume, no first-part replay, server commit followed by a lost response, stale cancellation refusal, explicit draft deletion, private downloads, publication and 25 automated viewport and accessibility checks. A separate local verification exercised a layered PSD and a 314,542,120-byte synthetic file across 600 parts.

The staging backup restored into an isolated local PostgreSQL cluster. All 35 source tables, schema and permissions matched before the forward migration rehearsal. A read-only check of VI-01-0014 matched its 43 stored parts and preparation digest, passed ClamAV and parsed successfully. These results cover the tested files and configurations. Hosted scanner availability, public-domain settings and the older VI-01-0013 source require separate operator verification.
