import { tsImport } from "tsx/esm/api";
import nextEnv from "@next/env";
import { templateFontPath } from "../../src/server/catalogue-presentation.js";
import { createHash } from "node:crypto";
import { trustedRenderAsset } from "../../src/server/delivery/render-assets.js";

export async function databaseCatalogue(designIds) {
  nextEnv.loadEnvConfig(process.cwd(), true);
  const { backendConfig } = await tsImport(
    "../../src/server/environment.ts",
    import.meta.url,
  );
  const { createPool, assertDatabaseIdentity } = await tsImport(
    "../../src/server/database/pool.ts",
    import.meta.url,
  );
  const { storefrontCatalogue } = await tsImport(
    "../../src/server/commerce/catalogue.ts",
    import.meta.url,
  );
  const config = backendConfig(),
    pool = createPool(config);
  try {
    await assertDatabaseIdentity(pool, config);
    const data = await storefrontCatalogue(pool, 1, designIds);
    const legacy = await pool.query(
      `SELECT p.legacy_design_id AS design,r.document FROM products p JOIN product_template_revisions r ON r.product_id=p.id AND r.revision='legacy-v1' WHERE p.legacy_design_id=ANY($1::integer[])`,
      [data.products.map((p) => p.id)],
    );
    const originals = new Map(
      legacy.rows.map((row) => [row.design, row.document]),
    );
    return {
      ...data,
      products: data.products
        .filter((product) => product.available)
        .map((product) => ({
          ...product,
          legacyTemplateDocument: originals.get(product.id),
        })),
    };
  } finally {
    await pool.end();
  }
}

// Renderer access is restricted to objects recorded for this product. Private
// source archives are never returned, fetched, or exposed to Chromium.
export async function databaseRenderAssets(design) {
  nextEnv.loadEnvConfig(process.cwd(), true);
  const { backendConfig } = await tsImport(
    "../../src/server/environment.ts",
    import.meta.url,
  );
  const { createPool, assertDatabaseIdentity } = await tsImport(
    "../../src/server/database/pool.ts",
    import.meta.url,
  );
  const config = backendConfig(),
    pool = createPool(config);
  try {
    await assertDatabaseIdentity(pool, config);
    const { rows } = await pool.query(
      "SELECT r.assets,r.document,r.revision FROM product_template_revisions r JOIN products p ON p.id=r.product_id WHERE p.legacy_design_id=$1",
      [design],
    );
    const ref =
      process.env[`${config.environment.toUpperCase()}_SUPABASE_PROJECT_REF`];
    const assets = new Map();
    const { derivedAssetBytes } = await tsImport(
      "../../src/server/admin/derived-assets.ts",
      import.meta.url,
    );
    for (const row of rows)
      for (const asset of Object.values(row.assets)) {
        if (
          asset.uploadId &&
          asset.url ===
            `/assets/admin-templates/${asset.uploadId}/${asset.sha256}.webp`
        ) {
          const result = await derivedAssetBytes(
            pool,
            config,
            asset.uploadId,
            asset.sha256,
          );
          if (!result) throw Error("Published artwork unavailable");
          assets.set(asset.url, result);
        }
      }
    for (const row of rows)
      for (const asset of Object.values(row.assets)) {
        if (trustedRenderAsset(asset, ref)) assets.set(asset.url, asset);
      }
    for (const row of rows)
      for (const page of [row.document, ...(row.document.pages || [])])
        for (const font of page.fonts || []) {
          const path = templateFontPath(design, row.revision, font.src);
          if (path) {
            const body = Buffer.from(font.src.split(",")[1], "base64");
            assets.set(path, {
              body,
              bytes: body.length,
              sha256: createHash("sha256").update(body).digest("hex"),
              mimeType: "font/woff2",
            });
          }
        }
    const aliases = await pool.query(
      "SELECT path,target_url FROM catalogue_asset_aliases WHERE target_url=ANY($1::text[])",
      [[...assets.keys()]],
    );
    for (const alias of aliases.rows)
      assets.set(alias.path, assets.get(alias.target_url));
    return assets;
  } finally {
    await pool.end();
  }
}
