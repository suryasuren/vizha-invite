# Product catalogue and reporting

Decision: store business taxonomy as rows with foreign keys, not PostgreSQL ENUMs. Four product types: Digital E Invitation (available), Printed Card, Video Invitation and Web Invitation (coming soon). Lifecycle states are constrained text; adding a state requires a reviewed migration. Adding an occasion does not.

## Research and decisions

- PostgreSQL documents ENUMs as static ordered sets; removal/reordering requires recreating the type: https://www.postgresql.org/docs/current/datatype-enum.html
- Medusa supports categories as managed records and products in multiple categories: https://docs.medusajs.com/user-guide/products/categories
- Shopify separates products from priced, SKU-bearing variants: https://shopify.dev/docs/api/admin-graphql/latest/objects/ProductVariant
- Shopify order lines retain titles, quantities, prices and allocated discounts: https://shopify.dev/docs/api/storefront/latest/objects/orderlineitem
- Razorpay retries webhook delivery, so confirmations must be idempotent: https://razorpay.com/docs/webhooks/best-practices/

These are documented commerce patterns, not claims about private Facebook/Apple implementations. We adopt the parts needed for this product, without adding microservices or a separate analytics database.

## Implementation sequence

1. Add normalized types, categories, products, product-category links and variants. Seed the existing design without changing its legacy editor ID. UUIDs are stable database identities; codes/SKUs are unique business identifiers, independent of category names. Archive instead of deleting referenced products.
2. Resolve cart availability and checkout prices from PostgreSQL. Serve the visual catalogue and checkout from database records through SSR and paginated public APIs. Keep versioned editor/design assets compatible with those records. Future product publishing must also provide its editor template/assets; a new database row alone does not create a design.
3. Preserve purchased snapshots. Add immutable per-line financial facts with quantity, unit amount, allocated discount, allocated tax and charged amount in integer minor units. Allocate rounding deterministically so lines reconcile exactly to the order. Historical rows lacking sufficient original price information remain explicitly unallocated; never use today's price to reconstruct yesterday's sale.
4. Derive metrics from persisted facts in a single SQL statement, separately for test/live and currency. Aggregate payments and carts independently to avoid join multiplication. Repeated or late confirmations cannot add sales twice. Safely remove purchased, unchanged saved cart items after verified capture in both test and live mode. Preserve later edits and newly added copies. Test checkout never starts live fulfilment.
5. Expose reporting through an operator CLI, not a public financial endpoint. Storefront roles can read catalogue rows but cannot edit prices/categories. All new tables have RLS and no Supabase public API grants. A future admin dashboard needs explicit staff authorization before exposing catalogue mutations or reports.
6. Test against isolated local PostgreSQL before migrating hosted Staging. Production remains untouched.

## Metric definitions

- Completed purchases: distinct orders with a verified captured/refunded payment, counted once per product. Refunds do not erase the historical purchase.
- Units purchased: sum of purchased line quantities, including refunded purchases. It is not a count of payment attempts.
- Revenue excluding tax before refunds: sum of original line subtotal minus discount for confirmed purchases; excludes GST and gateway fees. This is sales reporting, not profit or an accounting ledger.
- Collected including tax: original charged line amounts. Refunds including tax are allocated pro rata across order lines, with exact integer reconciliation. Net collected is original collected minus that allocated refund. The provider currently supplies order/payment-level refunds, so allocations are not evidence that a particular design was refunded. Exact item-specific refund reporting requires an explicit refund-line workflow.
- Saved cart users: distinct authenticated customer carts currently containing the product. Multiple personalized copies in one cart count as one user. Active saved cart users additionally require a cart update in the last 30 days. Guests do not have saved carts; currently-online visitors are not counted.
- Missing financial facts: reported separately; historical incomplete records are not silently treated as zero revenue.
- Test and live orders are never combined. Monetary report values are decimal strings in paise to preserve PostgreSQL bigint precision.

## Operational boundaries

Catalogue editing/publishing UI, staff roles, exact refund-line attribution, guest server carts, multiple currencies, physical stock/shipping, and video/web fulfilment are separate future work. Only Digital E Invitation is allowed by checkout even if another product type is accidentally marked available. Storefront prices and metadata now come from PostgreSQL; checkout independently validates the database price. The UI currently loads catalogue API pages for its existing client-side filtering. Move filtering/pagination fully server-side before growing to a large catalogue; the current one-product collection does not need a search service.

## Verification and rollout — 14 November 2026

Migrations 004–005 are applied to Supabase Staging; Production was not changed. Four types and nine occasions are seeded, including Reception to preserve the existing design's two categories. `Silk & Temple` retains editor ID `1`, gets product code `VZH-000001` and default SKU `VZH-000001-DIGITAL`, and remains priced at 24,900 paise before existing checkout tax. Categories are reusable across product types through their products; there is no duplicated Wedding record for every future format.

All 23 backend tests, 54 unit tests, desktop/mobile browser flows, lint, TypeScript and the isolated webpack build passed. Hosted checks verified the public catalogue response, invalid pagination rejection, RLS on all six new tables and absence of `anon`/`authenticated`/`service_role` SELECT grants. No real payment was charged during these checks. Historical Staging backfill reported zero missing financial lines.

The first hosted migration attempt rolled back after a lock deadlock. The runner now preserves already-correct RLS policies instead of dropping/recreating them, fails closed on policy drift, and reports migrations as applied only after commit. The subsequent transaction succeeded. Future releases still need bounded migration windows and monitoring; this is not a zero-downtime guarantee.

## Database cart and object storage — 14 November 2026

- The first design cover is served from Staging Supabase Storage, bucket `catalogue-public`, under a product-code/SHA-256 path. Uploads are non-overwriting, MIME/size checked and verified by downloading and hashing before publishing the URL. The browser CSP allows only the configured project's HTTPS image origin. No Storage secret is bundled for the browser.
- Product names, descriptions, categories, prices, availability and cover URLs are fetched from PostgreSQL. There is no runtime static catalogue fallback. The offline email preview uses a clearly separated test fixture.
- Committed account carts never use localStorage, sessionStorage or IndexedDB. The cart screen loads the authenticated DB cart; successful item writes return the canonical state. Transient editor working copies are bounded to ten in-memory entries, cleared across account changes, and reused only when their saved version is current.
- Per-item mutations lock the owner's cart inside a transaction, check the expected server-issued version, validate the product and personalization, then change only the requested item. Full-cart compatibility writes also issue fresh item versions. A removed item cannot be silently restored by an old editor.
- Basic wording and complete Studio page documents are stored in private JSONB snapshots. Documents use the renderer's validator; mismatched design/language and temporary blob URLs are rejected. New larger file-upload workflows need private object storage and authorization; this change uploads only public catalogue artwork.
- Cart reads use indexed owner and cart/item keys. Item lookup is approximately O(log N) with the B-tree indexes; reading/validating the returned personalized content necessarily costs O(k + bytes), with k currently capped at five. Browser product lookup uses a Map. No claim of universal constant-time processing is made.
- Add/update/remove controls wait for committed server success. Request timeouts, cancellation on page disposal, pending-write navigation warnings and conflict errors protect against misleading success. Unavailable products remain visible in saved carts but cannot proceed to checkout.

Verification includes real local PostgreSQL tests for account isolation, concurrent edits, removed-item resurrection, server-issued versions, Unicode wording and two-page Studio preservation. Desktop/mobile browser tests use fresh browser contexts with only a session cookie; no local application storage is copied. Hosted Staging receives migrations and the public cover only; customer test fixtures use the isolated local database.

Final checks passed: 23 PostgreSQL integration tests, 54 unit tests, desktop (1440 px) and mobile (390 px) authenticated browser journeys, lint, TypeScript and an isolated optimized webpack build. Read-only hosted Staging browser checks at 1440, 768 and 390 px confirmed the database price, loaded Supabase cover, no CSP violations or horizontal overflow, and rejection of unauthenticated cart access. No live payment or Production deployment was performed.
