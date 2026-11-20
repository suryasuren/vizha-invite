import { matchesSupabaseProject } from "../../src/server/database/project-url.js";
import nextEnv from "@next/env";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { backendConfig } from "../../src/server/environment";
import {
  createPool,
  assertDatabaseIdentity,
} from "../../src/server/database/pool";

nextEnv.loadEnvConfig(process.cwd(), true);
const config = backendConfig();
if (config.environment !== "staging")
  throw Error("This upload is Staging-only.");
const ref = process.env.STAGING_SUPABASE_PROJECT_REF || "";
const key = process.env.STAGING_SUPABASE_SECRET_KEY || "";
if (
  !/^[a-z]{20}$/.test(ref) ||
  !key.startsWith("sb_secret_") ||
  ref === process.env.PRODUCTION_SUPABASE_PROJECT_REF ||
  !matchesSupabaseProject(config.directURL, ref)
)
  throw Error(
    "Configure the matching Staging Supabase project and server-only secret key.",
  );
const origin = `https://${ref}.supabase.co`,
  bucket = "catalogue-public";
const bytes = await readFile(
  "public/assets/vow-and-bloom/silk-and-temple.webp",
);
if (
  bytes.length > 5 * 1024 * 1024 ||
  bytes.toString("ascii", 0, 4) !== "RIFF" ||
  bytes.toString("ascii", 8, 12) !== "WEBP"
)
  throw Error("The product cover must be a WebP image under 5 MB.");
const sha256 = createHash("sha256").update(bytes).digest("hex");
const path = `products/VZH-000001/cover/${sha256}.webp`;
const publicURL = `${origin}/storage/v1/object/public/${bucket}/${path}`;
async function storage(
  pathname: string,
  method = "GET",
  body?: BodyInit,
  headers: Record<string, string> = {},
) {
  return fetch(`${origin}/storage/v1/${pathname}`, {
    method,
    body,
    headers: { apikey: key, Authorization: `Bearer ${key}`, ...headers },
    redirect: "error",
    signal: AbortSignal.timeout(30000),
  });
}
const pool = createPool(config),
  editor = createPool(config, true);
try {
  await assertDatabaseIdentity(pool, config);
  const product = (
    await pool.query(
      "SELECT id FROM products WHERE code='VZH-000001' AND legacy_design_id=1",
    )
  ).rows[0];
  if (!product) throw Error("Expected Staging product not found.");
  const response = await storage(`bucket/${bucket}`);
  const existing = await response.json();
  if (!response.ok) {
    if (
      ![400, 404].includes(response.status) ||
      !/not found/i.test(existing.message || existing.error || "")
    )
      throw Error(`Storage bucket check failed (${response.status}).`);
    const created = await storage(
      "bucket",
      "POST",
      JSON.stringify({
        id: bucket,
        name: bucket,
        public: true,
        file_size_limit: 5 * 1024 * 1024,
        allowed_mime_types: ["image/webp"],
      }),
      { "Content-Type": "application/json" },
    );
    if (!created.ok)
      throw Error(`Storage bucket creation failed (${created.status}).`);
  } else if (existing.public !== true)
    throw Error(
      "Existing bucket is private; refusing to change its access model.",
    );
  const uploaded = await storage(
    `object/${bucket}/${path}`,
    "POST",
    new Uint8Array(bytes),
    {
      "Content-Type": "image/webp",
      "Cache-Control": "public, max-age=31536000, immutable",
      "x-upsert": "false",
    },
  );
  if (!uploaded.ok) {
    const error = await uploaded.json();
    if (
      ![400, 409].includes(uploaded.status) ||
      !/duplicate|already exists/i.test(error.message || error.error || "")
    )
      throw Error(`Cover upload failed (${uploaded.status}).`);
  }
  // A public GET without credentials proves delivery before changing the catalogue.
  const verification = await fetch(publicURL, {
    redirect: "error",
    signal: AbortSignal.timeout(30000),
  });
  if (
    !verification.ok ||
    createHash("sha256")
      .update(Buffer.from(await verification.arrayBuffer()))
      .digest("hex") !== sha256
  )
    throw Error(
      "Uploaded cover verification failed; database URL was not changed.",
    );
  await editor.query(
    "UPDATE products SET preview_image=$1,metadata=metadata || $2::jsonb,updated_at=now() WHERE id=$3",
    [
      publicURL,
      JSON.stringify({
        coverAsset: {
          provider: "supabase",
          bucket,
          path,
          sha256,
          mimeType: "image/webp",
          bytes: bytes.length,
        },
      }),
      product.id,
    ],
  );
  console.log(
    JSON.stringify({
      environment: "staging",
      productCode: "VZH-000001",
      bucket,
      sha256,
      bytes: bytes.length,
      verified: true,
    }),
  );
} finally {
  await pool.end();
  await editor.end();
}
