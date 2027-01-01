# Vizha Invites

Next.js App Router frontend for the invitation storefront and browser-based studio. The approved visual design, styles, artwork, fonts and routes are preserved. Product and signed-in cart data are served by PostgreSQL.

## Run locally

Use Node.js 22.12.0 or later in the 22.x series to match `.nvmrc`. The supported range in `package.json` is `>=22.12.0 <27`.

```sh
npm ci
npm run dev
```

Open http://127.0.0.1:5173. Authentication uses this exact configured origin. During local Staging development, page navigation through `localhost` on the same configured port redirects to that origin before sign-in. API origin checks remain strict; hosted environments do not receive this local redirect.

For the production build:

```sh
npm run build
npm run preview
```

The production preview uses http://127.0.0.1:5175. `npm start` serves the production build on port 5173. Deploy with a Next.js-compatible host; `.next/` replaces the former `dist/` build.

Set `SITE_URL` to the real deployment origin before building to generate canonical URLs and the public sitemap. The server requires its environment-specific PostgreSQL configuration for the catalogue and authenticated cart. Credentials are never provided to the browser. Test checkout requires the server-only Razorpay configuration below.

Staging is hosted on Render as one Node.js web service defined in `render.yaml` (branch `staging` → https://staging.vizhainvites.com). Render runs `npm ci --include=dev && npm run build`, then `npm run start:render`, which binds `0.0.0.0:$PORT`. Background jobs (payment webhooks, operations monitor, photo cleanup) run in-process when `VIZHA_SCHEDULER=true`. Secrets are set in the Render dashboard, never in the repository. This app is not a static export.

## Structure

- `src/app/` — routes, metadata, shared document layout, error pages, robots and sitemap.
- `src/components/` — shared navigation, site shell, dialogs, route lifecycle and monitoring.
- `src/features/` — storefront, account, login, information pages and studio. React views own page composition; scoped controllers own interactive DOM regions.
- `src/lib/` — shared browser services, resource cleanup and site metadata.
- `src/server/` — server-only code: database, authentication, payments, delivery, admin, storage and background jobs.
- `public/` — original CSS, fonts, images and versioned editor templates. Application JavaScript is bundled by Next.js.
- `design-assets/` — not in the repository; local folder where `scripts/assets/restore.mjs` restores archived design sources from private R2. Never served as application assets.
- `scripts/` — command-line tools, grouped by purpose:
  - `database/` — migrations, schema manifest, Supabase bootstrap, local setup, backup and restore.
  - `operations/` — readiness and configuration checks, catalogue reports, delivery worker, payment recovery.
  - `templates/` — build, publish and verify invitation templates.
  - `testing/` — test runners, quality suites and rehearsals.
  - `probes/` — checks against a deployed staging site.
  - `email/` — email preview and test sends.
  - `api/`, `assets/`, `security/`, `production/`, `performance/`, `lib/`, `tools/` — API contracts, R2 assets, security scan, release tracker, font subsetting, shared helpers and setup tools (`tools/build-artwork.py` packages reviewed artwork; requires Python and Pillow).
- `docs/` — product, architecture and operations guides; `docs/standards/` holds the mandatory engineering standards and `docs/admin.md` the admin guide.
- `tests/` — document/QR validation, network tests, navigation journeys, visual comparisons, accessibility and performance checks.

`public/assets/catalogue.json` has been removed. PostgreSQL supplies the storefront, editor product metadata, cart product details and authoritative checkout prices. The first product cover is hosted in Supabase Storage; reusable editor templates remain versioned application assets. New designs need both a database entry and compatible rendering templates. The fixture under `tests/fixtures/` is only for the offline email preview, never an application fallback. See [catalogue architecture](docs/backend/catalogue-plan.md). The catalogue uses `/e-invitations/`; the legacy `/e-invitations.html` address permanently redirects there with query parameters preserved. `/printing/` redirects to `/shipping/`.

## Checks

```sh
npm run lint
npm run typecheck
npm run format:check
npm run test:unit
npm run test:studio:data
npm run build
npx playwright install chrome firefox webkit
# With the production preview running:
npm test
npm run test:motion
npm run test:performance:regression
npm run test:performance
```

Browser tests use disposable profiles and a local preview. Set `AUDIT_URL` to test another local port. Generated evidence stays in ignored `performance-results/`. See [test instructions](tests/performance/README.md).

## Storefront indexing

The eight routes in `src/lib/search-policy.js` allow indexing on `staging.vizhainvites.com`. Canonical links, sitemap entries and homepage structured data prefer `https://vizhainvites.com`. Staging can still appear in search results. Keep the staging `SITE_URL` on its own HTTPS origin for delivery links. Other hosted preview domains remain blocked.

Run `npm run test:quality -- seo` to check host rules and metadata locally. After deployment, verify that the public homepage returns `X-Robots-Tag: index, follow`, that `/robots.txt` allows the storefront, and that Studio, admin, API, login, account, cart and downloads retain `noindex`. Check the live domain in Lighthouse with crawlability enabled.

## Frontend boundaries

Email OTP authentication, profile onboarding, database sessions, authenticated carts and purchase history now use the Node.js/PostgreSQL backend. Google and password login are disabled. Signed-in cart items and their committed personalization are stored only in PostgreSQL. Add/update/remove actions confirm only after the API succeeds. Temporary cart-editor working copies stay in bounded memory until saved; they are not the cart authority. Shortlists, language preferences and standalone Studio projects retain their existing browser-local behavior. Razorpay checkout remains Test Mode; live payment acceptance and automated customer fulfilment are not enabled. Local development can use hosted Supabase Staging. Check the configured database identity before running setup or migrations. The Production service in [render.yaml](render.yaml) is commented out.

See [backend setup and release requirements](docs/backend/implementation-plan.md). Local development uses `APP_ENV=staging`, with separate application and migration database credentials in ignored `.env.local`. For a **new isolated local database** run `npm run backend:setup`, `npm run backend:migrate -- --initialize`, then `npm run backend:check`. For an existing Staging database, use the backend guide and omit `--initialize`. The setup script requires Homebrew PostgreSQL 16 and starts its own isolated database on port 55432. It does not install PostgreSQL or use a production database.

`npm run test:backend` creates and migrates an isolated local test database. When the app uses hosted Staging, tests load the preserved local credentials from ignored `.local/staging/local-test-environment.json`; they never run fixtures against Supabase. Then `npm run test:backend:browser` starts a disposable server on port 5176 and tests desktop/mobile OTP, onboarding, failed-save feedback, stale edits, item removal, personalized quick/Studio restoration in fresh browser contexts, history and logout using captured email delivery. These tests never send real email and do not demonstrate inbox delivery. The earlier preview-only login tests using `123456` are superseded by these tests.

`GET /api/storefront/catalogue/?page=1` supplies the existing renderer contract from database rows. The public `GET /api/catalogue/?category=wedding&page=1` endpoint returns paginated product information, types and categories, without financial reports or customer data. Run `npm run backend:catalogue:report -- --mode=test` for private Staging metrics (use `--mode=live` to report live orders separately; this does not enable live checkout). `--page=2` selects the next 50 products. Amounts are strings in paise; refunds are explicitly labelled proportional order allocations. `npm run backend:catalogue:backfill` fills provable legacy line finances in Staging only and reports any missing facts. A private admin template library is available at `/admin/`; no public reporting endpoint is enabled.

Read the [frontend architecture](docs/frontend.md) before extending a controller or editor tool. Follow the [public website workflow](docs/standards/MASTER_ENGINEERING_STANDARDS.md#where-to-start).

## Product artwork storage

Staging uses the public `catalogue-public` Supabase bucket for non-personalized product covers. `npm run backend:catalogue:upload-cover` checks the selected Staging project and database identity, uploads an immutable SHA-256-addressed WebP, downloads it to verify its bytes, and only then updates the product URL in PostgreSQL. Re-running it safely reuses the same verified object. `STAGING_SUPABASE_SECRET_KEY` belongs only in ignored environment secrets; it is used by the operator upload command, never frontend code. Personalized names, invitation layouts and customer exports must not be put in this public bucket.

`GET /api/cart/` reads the authenticated account's cart. `PUT`/`DELETE /api/cart/items/:id/` mutate a single saved invitation using its last server-issued version. A conflicting edit returns 409; it cannot silently overwrite another device's work. Current limits are five cart items and 4 MiB per mutation. The legacy full-cart PUT remains revision-protected for compatibility, but the frontend uses item operations.

## Invitation delivery preparation

Run `npm run email:preview` to render the current two-page invitation and a branded transactional email locally. It writes `performance-results/email-delivery/email.html`, desktop/mobile screenshots, and the separate original-resolution PNGs (1440 × 1920 for this template). It uses an isolated Chrome profile, checks both venue QR codes in the final pixels, and sends nothing. Install Chrome or set `BROWSER_CHANNEL` to an installed Playwright browser channel.

The email contains all pages of one invitation. A three-item order creates three separate messages, even if all three items use the same design. The order item's committed personalization determines the output, not the catalogue thumbnail or the currently selected Studio page. PNGs retain original resolution and are compressed losslessly. A conservative 18 MB encoded attachment budget stops oversized deliveries; those require a private download URL instead of missing pages or lower-quality images. The download button appears only when a real download URL is supplied.

### Local Review order test

When Razorpay test checkout is not configured, set `ENABLE_REVIEW_EMAIL_TEST=true` in `.env.local` to send test emails when **Review order** is clicked after saving valid contact details. The usual order review remains visible; no payment is taken and the cart is retained. All pages of each committed cart item are rendered, with one separate email per item. The recipient is always the server's `RESEND_TEST_EMAIL`, regardless of the email entered at checkout. The button shows progress and results use the existing five-second toast. Repeating an unchanged invitation does not send it again; editing it produces a new test version.

This endpoint is restricted to development mode, localhost, same-origin JSON requests and test sending mode. It is disabled in production even if the flag is accidentally enabled. It limits a request to five invitations/12 MB of editing data and runs one render/send worker at a time. Test receipts are retained under `performance-results/cart-review-email/`. Do not delete a pending receipt to retry an uncertain delivery; check Resend first. The CLI test-send command below remains available.

`node tests/migration/cart-review-email.mjs` verifies button loading, contact validation, payloads and notifications with intercepted email requests. `node tests/migration/review-email-worker.mjs` checks the real local route guards and renders both quick-editor and three-page Studio snapshots with a mock sender. Neither test sends email. Both expect the local development server on port 5173.

Resend support lives in `src/server/delivery/`. There is **no production send endpoint and no live checkout trigger yet**. Payment, a durable order store, a delivery ledger, private download storage and a production rendering worker are still required to automate customer delivery. The local Chromium renderer in `scripts/lib/` is verified for the current template; it does not run inside the web server. Verify fonts/platform rendering and custom artwork before enabling a deployed worker.

Without a domain, keep `EMAIL_DELIVERY_MODE=test`. Add `RESEND_API_KEY` and the email address associated with your Resend account as `RESEND_TEST_EMAIL` in an untracked `.env.local` file. Never use `NEXT_PUBLIC_` for these values. The email commands automatically load `.env.local` using Next's environment loader. `npm run email:check` reports configuration status without displaying credentials or contacting Resend. It exits with code 1 when required settings are missing. After inspecting the local preview, an operator can explicitly send the sample to their own address:

```sh
npm run email:check
npm run email:preview
npm run email:test -- --send
```

`npm run email:test` without `--send` does not send anything. The test command never sends to checkout customers. Each submitted preview gets a private local receipt in `performance-results/email-delivery/test-receipts/`. Parallel commands and returning to an older preview cannot send the same message again. A timeout leaves a pending receipt for manual review in Resend; do not delete receipts to retry an uncertain request. These receipts are local development data, not a production delivery ledger.

Production requires a verified domain, `RESEND_FROM`, a real `SITE_URL`, and `EMAIL_DELIVERY_MODE=live`; optionally configure a support `RESEND_REPLY_TO` address. Local `.env.local` files are ignored by Git and are not deployed. Add secrets separately to the deployed worker's environment when that worker is configured; never put the API key into `render.yaml`, client code or public build variables. A successful configuration check does not verify a key with Resend or confirm domain ownership. See [Resend attachments](https://resend.com/docs/dashboard/emails/attachments) and [idempotency](https://resend.com/docs/dashboard/emails/idempotency-keys).

The future worker calls `deliverOrder(orderId, dependencies)`. `orders.getPaidOrder` must load an immutable order from the server database only after server-side payment verification. Never accept browser-supplied `paymentStatus`. Persist each item's fully resolved document, product name, customer and version at purchase, so later edits cannot alter an already purchased invitation.

The ledger adapter must implement atomic unique claims on `(orderId, itemId)`, persist the exact prepared payload and idempotency key before sending, retain provider IDs on acceptance, and hold ambiguous requests for reconciliation. Resend deduplication lasts 24 hours; it does not replace the durable ledger. A provider API acceptance is not delivery. Process verified Resend delivered/bounced/failed webhooks when that backend is connected. Preparation failures may be retried after correction; ambiguous sends must first be checked against the provider record. No in-memory ledger is suitable for production.

Validation: `node --test tests/unit/invitation-delivery.test.mjs` covers page preservation, different cart items, duplicate fulfillment, failure isolation, unsafe links, provider failures and test-only recipient restrictions. Preview rendering additionally checks real fonts, images, QR scanning and narrow-email layout. Email-client inbox testing and actual Resend delivery remain pending credentials.

## Contributing

Use [AGENTS.md](AGENTS.md) for repository rules and installed Next.js guides. [CLAUDE.md](CLAUDE.md) directs public website work to the same standards.

Write a descriptive commit title such as “Show cart totals after a price edit”. Enable the [commit hook](.githooks/commit-msg) once per clone with `git config core.hooksPath .githooks`. It rejects vague titles like `updated` and `wip` and accepts generated merge, revert, `fixup!` and `squash!` titles. Reserve `git commit --no-verify` for emergencies. See the [historical commit notes](docs/ARCHITECTURE_DECISIONS.md#historical-commit-notes) when planning a rollback.

## Razorpay test payments

See [Razorpay Test Mode setup and recovery](docs/razorpay-test-payments.md). The cart now supports secure test checkout, server verification, encrypted order storage, status recovery and authenticated webhooks. Test payments never trigger live delivery. For the approved staging mailbox, see [automatic video rendering and test email](docs/production-engineering/delivery-recovery.md#staging-video-tests). Run `npm run payments:check` to inspect setup without revealing credentials. Dashboard webhook registration and hosted deployment are separate setup steps.

## Application-wide engineering standards

Start with the [master engineering standards](docs/standards/MASTER_ENGINEERING_STANDARDS.md). The [admin guide](docs/admin.md) covers E Invite Templates and Role Management. For new video masters, follow the [video template specification](docs/standards/video-template-v1/README.md) and [Premiere handoff checklist](docs/standards/video-template-v1/AUTHORING.md).
