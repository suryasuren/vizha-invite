# Vizha Invites

Next.js App Router frontend for the invitation storefront and browser-based studio. The approved visual design, original styles, artwork, fonts, routes, and local storage keys are preserved.

## Run locally

Use Node.js 20.9 or newer.

```sh
npm ci
npm run dev
```

Open http://localhost:5173. Stop any older static server using that port first.

For the production build:

```sh
npm run build
npm run preview
```

The production preview uses http://localhost:5175. `npm start` serves the production build on port 5173. Deploy with a Next.js-compatible host; `.next/` replaces the former `dist/` build.

Set `SITE_URL` to the real deployment origin before building to generate canonical URLs and the public sitemap. Browsing and editing require no backend credentials. Test checkout requires the server-only Razorpay configuration below.

For Netlify, the repository-root `netlify.toml` sets `npm run build` and the `.next` publish directory, overriding the former `dist` setting in the dashboard. Keep the base directory at this repository root, where `package.json` lives. The official `@netlify/plugin-nextjs` adapter is explicitly enabled in `netlify.toml` and installed in `devDependencies`; it creates the server handler, public assets and routing rules needed to serve this app. Publishing raw `.next` files without this adapter produces a Netlify 404 even when `next build` succeeds. This app is not a static export.

Commit and push `netlify.toml`, `package.json` and `package-lock.json`, then redeploy with the build cache cleared. Remove `NETLIFY_NEXT_PLUGIN_SKIP` from the Netlify environment if it was previously set to `true` or `1`. The deploy log should show the Next.js plugin running and functions being packaged. To verify packaging locally without publishing, run `npx netlify-cli build --offline`. See [Netlify’s Next.js adapter](https://docs.netlify.com/build/frameworks/framework-setup-guides/nextjs/overview/).

## Structure

- `src/app/` — routes, metadata, shared document layout, error pages, robots and sitemap.
- `src/components/` — shared navigation, site shell, dialogs, route lifecycle and monitoring.
- `src/features/` — storefront, account, login, information pages and studio. React views own page composition; scoped controllers own interactive DOM regions.
- `src/lib/` — shared browser services, resource cleanup and site metadata.
- `public/` — original CSS, fonts, images and catalogue data. Application JavaScript is bundled by Next.js.
- `design-assets/` — retained source artwork, generation records and visual references; never served as application assets.
- `tools/build-artwork.py` — packages reviewed artwork sources into `public/assets/artwork/` (requires Python and Pillow).
- `tests/` — document/QR validation, network tests, navigation journeys, visual comparisons, accessibility and performance checks.

Edit `public/assets/catalogue.json` to update the 33-design collection, then rebuild. There is no HTML regeneration step. The catalogue uses `/e-invitations/`; the legacy `/e-invitations.html` address permanently redirects there with query parameters preserved. `/printing/` redirects to `/shipping/`.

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

Browser tests use disposable profiles and a local preview. Set `AUDIT_URL` to test another local port. Generated evidence stays in ignored `performance-results/`. See [test instructions](tests/performance/README.md) and [migration verification](docs/migration.md).

## Frontend boundaries

Login and account screens remain demos. Saved designs, language preferences and studio drafts remain local to the browser. Razorpay Test Mode checkout is implemented; production authentication, live payment acceptance and automated customer delivery are not enabled. The studio keeps its existing editing, uploads, QR generation, previews and watermarked proof exports.

Read [frontend architecture](docs/frontend.md) before extending a controller or editor tool. The mandatory rules remain [CLAUDE.md](CLAUDE.md), [PUBLIC-WEBSITE-STANDARDS.md](PUBLIC-WEBSITE-STANDARDS.md), and [FRONTEND-SYSTEM-DESIGN.md](FRONTEND-SYSTEM-DESIGN.md).

## Invitation delivery preparation

Run `npm run email:preview` to render the current two-page invitation and a branded transactional email locally. It writes `performance-results/email-delivery/email.html`, desktop/mobile screenshots, and the separate original-resolution PNGs (1440 × 1920 for this template). It uses an isolated Chrome profile, checks both venue QR codes in the final pixels, and sends nothing. Install Chrome or set `BROWSER_CHANNEL` to an installed Playwright browser channel.

The email contains all pages of one invitation. A three-item order creates three separate messages, even if all three items use the same design. The order item's committed personalization determines the output, not the catalogue thumbnail or the currently selected Studio page. PNGs retain original resolution and are compressed losslessly. A conservative 18 MB encoded attachment budget stops oversized deliveries; those require a private download URL instead of missing pages or lower-quality images. The download button appears only when a real download URL is supplied.

### Local Review order test

When Razorpay test checkout is not configured, set `ENABLE_REVIEW_EMAIL_TEST=true` in `.env.local` to send test emails when **Review order** is clicked after saving valid contact details. The usual order review remains visible; no payment is taken and the cart is retained. All pages of each committed cart item are rendered, with one separate email per item. The recipient is always the server's `RESEND_TEST_EMAIL`, regardless of the email entered at checkout. The button shows progress and results use the existing five-second toast. Repeating an unchanged invitation does not send it again; editing it produces a new test version.

This endpoint is restricted to development mode, localhost, same-origin JSON requests and test sending mode. It is disabled on production/Netlify even if the flag is accidentally enabled. It limits a request to five invitations/12 MB of editing data and runs one render/send worker at a time. Test receipts are retained under `performance-results/cart-review-email/`. Do not delete a pending receipt to retry an uncertain delivery; check Resend first. The CLI test-send command below remains available.

`node tests/migration/cart-review-email.mjs` verifies button loading, contact validation, payloads and notifications with intercepted email requests. `node tests/migration/review-email-worker.mjs` checks the real local route guards and renders both quick-editor and three-page Studio snapshots with a mock sender. Neither test sends email. Both expect the local development server on port 5173.

Resend support lives in `src/server/delivery/`. There is **no production send endpoint and no live checkout trigger yet**. Payment, a durable order store, a delivery ledger, private download storage and a production rendering worker are still required to automate customer delivery. The local Chromium renderer in `scripts/lib/` is verified for the current template; it is not packaged as a Netlify function. Verify fonts/platform rendering and custom artwork before enabling a deployed worker.

Without a domain, keep `EMAIL_DELIVERY_MODE=test`. Add `RESEND_API_KEY` and the email address associated with your Resend account as `RESEND_TEST_EMAIL` in an untracked `.env.local` file. Never use `NEXT_PUBLIC_` for these values. The email commands automatically load `.env.local` using Next's environment loader. `npm run email:check` reports configuration status without displaying credentials or contacting Resend. It exits with code 1 when required settings are missing. After inspecting the local preview, an operator can explicitly send the sample to their own address:

```sh
npm run email:check
npm run email:preview
npm run email:test -- --send
```

`npm run email:test` without `--send` does not send anything. The test command never sends to checkout customers. Each submitted preview gets a private local receipt in `performance-results/email-delivery/test-receipts/`. Parallel commands and returning to an older preview cannot send the same message again. A timeout leaves a pending receipt for manual review in Resend; do not delete receipts to retry an uncertain request. These receipts are local development data, not a production delivery ledger.

Production requires a verified domain, `RESEND_FROM`, a real `SITE_URL`, and `EMAIL_DELIVERY_MODE=live`; optionally configure a support `RESEND_REPLY_TO` address. Local `.env.local` files are ignored by Git and are not uploaded to Netlify. Add secrets separately to the deployed worker's environment when that worker is configured; never put the API key into `netlify.toml`, client code or public build variables. A successful configuration check does not verify a key with Resend or confirm domain ownership. See [Resend attachments](https://resend.com/docs/dashboard/emails/attachments) and [idempotency](https://resend.com/docs/dashboard/emails/idempotency-keys).

The future worker calls `deliverOrder(orderId, dependencies)`. `orders.getPaidOrder` must load an immutable order from the server database only after server-side payment verification. Never accept browser-supplied `paymentStatus`. Persist each item's fully resolved document, product name, customer and version at purchase, so later edits cannot alter an already purchased invitation.

The ledger adapter must implement atomic unique claims on `(orderId, itemId)`, persist the exact prepared payload and idempotency key before sending, retain provider IDs on acceptance, and hold ambiguous requests for reconciliation. Resend deduplication lasts 24 hours; it does not replace the durable ledger. A provider API acceptance is not delivery. Process verified Resend delivered/bounced/failed webhooks when that backend is connected. Preparation failures may be retried after correction; ambiguous sends must first be checked against the provider record. No in-memory ledger is suitable for production.

Validation: `node --test tests/unit/invitation-delivery.test.mjs` covers page preservation, different cart items, duplicate fulfillment, failure isolation, unsafe links, provider failures and test-only recipient restrictions. Preview rendering additionally checks real fonts, images, QR scanning and narrow-email layout. Email-client inbox testing and actual Resend delivery remain pending credentials.

[AGENTS.md](AGENTS.md) points coding agents to the installed Next.js version’s local documentation.

## Razorpay test payments

See [Razorpay Test Mode setup and recovery](docs/razorpay-test-payments.md). The cart now supports secure test checkout, server verification, encrypted order storage, status recovery and authenticated webhooks. Test payments never trigger live delivery. Run `npm run payments:check` to inspect setup without revealing credentials. Dashboard webhook registration and hosted deployment are separate setup steps.
