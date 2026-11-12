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

Set `SITE_URL` to the real deployment origin before building to generate canonical URLs and the public sitemap. No backend credentials are required.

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

Login and account screens remain demos. Saved designs, language preferences and studio drafts remain local to the browser. There is no production authentication, checkout, payment processing, cloud storage or email delivery. The studio keeps its existing editing, uploads, QR generation, previews and watermarked proof exports.

Read [frontend architecture](docs/frontend.md) before extending a controller or editor tool. The mandatory rules remain [CLAUDE.md](CLAUDE.md), [PUBLIC-WEBSITE-STANDARDS.md](PUBLIC-WEBSITE-STANDARDS.md), and [FRONTEND-SYSTEM-DESIGN.md](FRONTEND-SYSTEM-DESIGN.md).

[AGENTS.md](AGENTS.md) points coding agents to the installed Next.js version’s local documentation.
