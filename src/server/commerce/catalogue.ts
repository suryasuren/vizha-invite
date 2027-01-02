import type { Pool, PoolClient } from "pg";
import {
  catalogueAsset,
  catalogueDocument,
} from "../catalogue-presentation.js";
import { BackendError } from "../environment";
import { reportFailure } from "../observability.js";

type CheckoutProduct = {
  id: number;
  catalogProductId: string;
  variantId: string;
  code: string;
  sku: string;
  name: string;
  format: string;
  price: number;
  unitAmount: number;
  videoId?: string | null;
};

export async function checkoutProducts(db: Pool | PoolClient, ids: number[]) {
  if (ids.length > 5 || ids.some((id) => !Number.isSafeInteger(id) || id < 1))
    throw new BackendError(
      "Invalid invitation selection.",
      400,
      "INVALID_CART",
    );
  const { rows } = await db.query<CheckoutProduct>(
    `SELECT p.legacy_design_id AS id,p.id AS "catalogProductId",v.id AS "variantId",
      p.code,v.sku,p.name,t.code AS format,v.unit_amount AS "unitAmount",
      v.unit_amount::float8 / 100 AS price,p.metadata->>'videoId' AS "videoId"
     FROM products p JOIN product_types t ON t.id=p.type_id
     JOIN product_variants v ON v.product_id=p.id AND v.is_default
     WHERE p.legacy_design_id=ANY($1::integer[]) AND p.status='active'
       AND t.status='available' AND t.code IN ('digital-e-invitation','video-invitation')
       AND v.status='active' AND v.currency='INR'`,
    [ids],
  );
  return rows;
}

export async function publicCatalogue(pool: Pool, page = 1, category?: string) {
  const { rows } = await pool.query(
    `SELECT p.id,p.legacy_design_id AS "designId",p.code,p.slug,p.name,p.description,
     p.preview_image AS "previewImage",t.code AS "productType",v.id AS "variantId",v.sku,
     v.unit_amount AS "unitAmount",v.currency,
     coalesce((SELECT jsonb_agg(jsonb_build_object('slug',c.slug,'name',c.name) ORDER BY c.sort_order,c.slug)
       FROM product_category_links l JOIN product_categories c ON c.id=l.category_id
       WHERE l.product_id=p.id AND c.status='active'),'[]'::jsonb) AS categories
     FROM products p JOIN product_types t ON t.id=p.type_id
     JOIN product_variants v ON v.product_id=p.id AND v.is_default AND v.status='active'
     WHERE p.status='active' AND t.status='available' AND t.code='digital-e-invitation' AND ($2::text IS NULL OR EXISTS(
       SELECT 1 FROM product_category_links l JOIN product_categories c ON c.id=l.category_id
       WHERE l.product_id=p.id AND c.slug=$2 AND c.status='active'))
     ORDER BY p.created_at DESC,p.code DESC,p.id DESC LIMIT 51 OFFSET $1`,
    [(page - 1) * 50, category || null],
  );
  return { products: rows.slice(0, 50), page, hasMore: rows.length > 50 };
}

type StorefrontProduct = {
  id: number;
  catalogProductId: string;
  code: string;
  name: string;
  description: string;
  image: string;
  images: Record<string, string>;
  categories: string[];
  price: number;
  unitAmount: number;
  format: string;
  language: string;
  languageLabel: string;
  languages: string[];
  template: string | null;
  templateDocument: Record<string, unknown> | null;
  templateRevision: string | null;
  pageCount: number;
  collection: string;
  searchTerms: string;
  status: string;
  available: boolean;
  url: string;
  videoId?: string | null;
};

// metadata.languageImages: { hi: "<card artwork URL>" } for the languages a
// design offers besides its first, whose artwork is preview_image.
function languageImages(value: unknown, languages: string[]) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>)
      .filter(
        ([language, src]) =>
          languages.includes(language) &&
          typeof src === "string" &&
          /^(https:\/\/|\/assets\/)/.test(src),
      )
      .map(([language, src]) => [language, catalogueAsset(src as string)]),
  );
}

export async function storefrontCatalogue(
  pool: Pool,
  page = 1,
  designIds?: number[],
  includeDocuments = true,
) {
  // Public browsing lists editable cards. Explicit design lookups also serve video cart items.
  const { rows } = await pool.query(
    `SELECT p.id,p.legacy_design_id,p.code,p.name,p.description,p.preview_image,
    p.template_key,p.metadata,p.status,r.document AS template_document,p.metadata->>'templateRevision' AS template_revision,v.unit_amount,t.code AS type_code,
    (p.status='active' AND t.status='available' AND v.status='active') AS available,
    coalesce((SELECT jsonb_agg(c.slug ORDER BY c.sort_order,c.slug) FROM product_category_links l
      JOIN product_categories c ON c.id=l.category_id WHERE l.product_id=p.id AND c.status='active'),'[]') AS categories
    FROM products p JOIN product_types t ON t.id=p.type_id
    LEFT JOIN product_template_revisions r ON $3::boolean AND r.product_id=p.id AND r.revision=p.metadata->>'templateRevision'
    JOIN product_variants v ON v.product_id=p.id AND v.is_default
    WHERE p.legacy_design_id IS NOT NULL AND
      (($2::integer[] IS NULL AND t.code='digital-e-invitation'
        AND p.status='active' AND t.status='available' AND v.status='active')
        OR p.legacy_design_id=ANY($2::integer[]))
    ORDER BY p.created_at DESC,p.code DESC,p.id DESC LIMIT 51 OFFSET $1`,
    [(page - 1) * 50, designIds ?? null, includeDocuments],
  );
  const labels: Record<string, string> = {
    ta: "Tamil",
    te: "Telugu",
    kn: "Kannada",
    ml: "Malayalam",
    hi: "Hindi",
    en: "English",
  };
  const products: StorefrontProduct[] = rows.slice(0, 50).map((row) => {
    const languages = Array.isArray(row.metadata.languages)
      ? row.metadata.languages.filter((value: string) =>
          Object.hasOwn(labels, value),
        )
      : [];
    return {
      id: row.legacy_design_id,
      catalogProductId: row.id,
      code: row.code,
      name: row.name,
      description: row.description,
      image: catalogueAsset(row.preview_image || ""),
      images: languageImages(row.metadata.languageImages, languages),
      categories: row.categories,
      price: row.unit_amount / 100,
      unitAmount: row.unit_amount,
      format:
        row.type_code === "digital-e-invitation" ? "digital" : row.type_code,
      language: languages[0] || "ta",
      languageLabel: labels[languages[0]] || "Tamil",
      languages,
      template: row.template_key,
      templateDocument: catalogueDocument(
        row.template_document,
        row.legacy_design_id,
        row.template_revision,
      ),
      templateRevision: row.template_revision || null,
      pageCount: row.metadata.pageCount || 1,
      collection: row.metadata.collection || "",
      searchTerms: row.metadata.searchTerms || "",
      status: row.status,
      available: row.available,
      url: "#collection",
      ...(row.type_code === "video-invitation"
        ? { videoId: row.metadata.videoId || null }
        : {}),
    };
  });
  const featuredIds = products
    .filter((p) => p.format === "digital")
    .map((p) => p.id);
  return {
    products,
    page,
    hasMore: rows.length > 50,
    featuredIds,
    homeFeaturedIds: featuredIds,
  };
}

type PublicCatalogue = Awaited<ReturnType<typeof storefrontCatalogue>>;
// Only overlap identical, public summary reads. No document, authenticated
// cart or completed response is retained here. Each caller still verifies
// database identity and applies its own request limits before entering.
const pendingSummaries = new WeakMap<
  Pool,
  Map<number, Promise<PublicCatalogue>>
>();
export function storefrontSummary(pool: Pool, page: number) {
  let pages = pendingSummaries.get(pool);
  if (!pages) pendingSummaries.set(pool, (pages = new Map()));
  const pending = pages.get(page);
  if (pending) return pending;
  const read = storefrontCatalogue(pool, page, undefined, false);
  if (pages.size >= 20) return read;
  const result = read.finally(() => pages.delete(page));
  pages.set(page, result);
  return result;
}

const publicCatalogues = new WeakMap<
  Pool,
  { at: number; value?: PublicCatalogue; pending?: Promise<PublicCatalogue> }
>();
const publicFresh = 30 * 1000;
const publicStale = 5 * 60 * 1000;
// Public presentation only: cart writes and checkout re-read availability and
// prices from the database, so a briefly older listing cannot sell anything.
const publicStaleIfError = 24 * 60 * 60 * 1000;

/**
 * Public storefront listing with stale-while-revalidate and stale-if-error.
 * `verify` (the database identity check) runs before every database read,
 * so the identity guarantee is unchanged while cached responses no longer
 * depend on the database being reachable at that moment.
 */
export function publicStorefrontCatalogue(
  pool: Pool,
  verify: () => Promise<void> = async () => {},
) {
  let entry = publicCatalogues.get(pool);
  if (!entry) publicCatalogues.set(pool, (entry = { at: 0 }));
  const current = entry;
  const age = Date.now() - current.at;
  const refresh = () =>
    (current.pending ??= verify()
      .then(() => storefrontSummary(pool, 1))
      .then((value) => {
        current.value = value;
        current.at = Date.now();
        return value;
      })
      .finally(() => {
        current.pending = undefined;
      }));
  if (current.value && age < publicFresh) return Promise.resolve(current.value);
  if (current.value && age < publicStale) {
    refresh().catch(reportFailure);
    return Promise.resolve(current.value);
  }
  const fallback = current.value && age < publicStaleIfError && current.value;
  return refresh().catch((error: unknown) => {
    if (!fallback) throw error;
    reportFailure(error);
    return fallback;
  });
}
