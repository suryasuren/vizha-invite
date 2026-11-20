import { matchesSupabaseProject } from "../../src/server/database/project-url.js";
// Staging operator command. Upload/verify immutable objects before atomically
// switching the catalogue. Customer records and previous revisions are retained.
import nextEnv from "@next/env";
import { readFile, readdir, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { resolve, extname, basename } from "node:path";
import { execFileSync } from "node:child_process";
import { backendConfig } from "../../src/server/environment.ts";
import {
  createPool,
  assertDatabaseIdentity,
} from "../../src/server/database/pool.ts";
nextEnv.loadEnvConfig(process.cwd(), true);
const config = backendConfig();
const ref = process.env.STAGING_SUPABASE_PROJECT_REF || "",
  key = process.env.STAGING_SUPABASE_SECRET_KEY || "";
if (
  config.environment !== "staging" ||
  !/^[a-z]{20}$/.test(ref) ||
  !key.startsWith("sb_secret_") ||
  ref === process.env.PRODUCTION_SUPABASE_PROJECT_REF ||
  !matchesSupabaseProject(config.directURL, ref)
)
  throw Error(
    "Matching Staging database and server Storage credentials required.",
  );
const [sourcePath, webPath] = process.argv.slice(2);
if (!sourcePath || !webPath || basename(sourcePath) !== "VI-01-0001.psd")
  throw Error("Pass the approved VI-01-0001.psd and generated web directory.");
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const psd = await readFile(sourcePath);
if (psd.toString("ascii", 0, 4) !== "8BPS") throw Error("Invalid PSD header.");
const sourceHash = hash(psd),
  revision = sourceHash;
const zipPath = resolve(webPath, "../VI-01-0001.zip");
execFileSync("python3", [
  "-c",
  `import zipfile,sys,hashlib
with zipfile.ZipFile(sys.argv[2],'w',zipfile.ZIP_DEFLATED,compresslevel=9) as z:z.write(sys.argv[1],'VI-01-0001.psd')
with zipfile.ZipFile(sys.argv[2]) as z:
 assert hashlib.sha256(z.read('VI-01-0001.psd')).hexdigest()==sys.argv[3]
`,
  sourcePath,
  zipPath,
  sourceHash,
]);
const archive = await readFile(zipPath);
if (archive.length > 50 * 1024 * 1024)
  throw Error("Private archive exceeds the current Storage limit.");
const origin = `https://${ref}.supabase.co`,
  pub = "catalogue-assets-public",
  priv = "catalogue-source-private";
const auth = { apikey: key, Authorization: `Bearer ${key}` };
async function request(route, options = {}, authenticate = true) {
  const url = route.startsWith("https:")
    ? route
    : `${origin}/storage/v1/${route}`;
  if (
    ![origin, `https://${ref}.storage.supabase.co`].includes(
      new URL(url).origin,
    )
  )
    throw Error("Untrusted Storage URL.");
  return fetch(url, {
    ...options,
    headers: { ...(authenticate ? auth : {}), ...options.headers },
    signal: AbortSignal.timeout(120000),
    redirect: "error",
  });
}
async function bucket(name, isPublic, mimes) {
  const r = await request(`bucket/${name}`),
    data = await r.json();
  if (r.ok) {
    if (data.public !== isPublic) throw Error("Unexpected bucket visibility.");
    return;
  }
  if (
    ![400, 404].includes(r.status) ||
    !/not found/i.test(data.message || data.error || "")
  )
    throw Error(`Bucket check ${r.status}`);
  const created = await request("bucket", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      id: name,
      name,
      public: isPublic,
      file_size_limit: 50 * 1024 * 1024,
      allowed_mime_types: mimes,
    }),
  });
  if (!created.ok) throw Error(`Bucket creation ${created.status}`);
}
async function resumable(bucket, path, bytes, mime) {
  const metadata = {
    bucketName: bucket,
    objectName: path,
    contentType: mime,
    cacheControl: "31536000",
  };
  const start = await request(
    `https://${ref}.storage.supabase.co/storage/v1/upload/resumable`,
    {
      method: "POST",
      headers: {
        "Tus-Resumable": "1.0.0",
        "Upload-Length": String(bytes.length),
        "Upload-Metadata": Object.entries(metadata)
          .map(([k, v]) => `${k} ${Buffer.from(v).toString("base64")}`)
          .join(","),
        "x-upsert": "false",
      },
    },
  );
  if (!start.ok) throw Error(`Resumable upload start ${start.status}`);
  const location = start.headers.get("location");
  if (!location) throw Error("Missing upload location.");
  let offset = 0;
  while (offset < bytes.length) {
    let finished = false;
    for (let attempt = 0; attempt < 3 && !finished; attempt++) {
      try {
        const response = await request(location, {
          method: "PATCH",
          headers: {
            "Tus-Resumable": "1.0.0",
            "Upload-Offset": String(offset),
            "Content-Type": "application/offset+octet-stream",
          },
          body: bytes.subarray(
            offset,
            Math.min(offset + 6 * 1024 * 1024, bytes.length),
          ),
        });
        if (!response.ok) throw Error(`Upload chunk ${response.status}`);
        const next = Number(response.headers.get("upload-offset"));
        if (
          !Number.isSafeInteger(next) ||
          next <= offset ||
          next > bytes.length
        )
          throw Error("Invalid upload offset.");
        offset = next;
        finished = true;
      } catch (error) {
        if (attempt === 2) throw error;
        const head = await request(location, {
          method: "HEAD",
          headers: { "Tus-Resumable": "1.0.0" },
        });
        const next = Number(head.headers.get("upload-offset"));
        if (
          !head.ok ||
          !Number.isSafeInteger(next) ||
          next < offset ||
          next > bytes.length
        )
          throw error;
        offset = next;
        if (offset === bytes.length) finished = true;
      }
    }
  }
}
let uploadedCount = 0;
async function upload(bytes, mime, bucketName, extension) {
  const sha256 = hash(bytes),
    path = `products/VI-01-0001/${sha256}${extension}`;
  const publicURL = `${origin}/storage/v1/object/public/${bucketName}/${path}`;
  const readURL =
    bucketName === pub
      ? publicURL
      : `object/authenticated/${bucketName}/${path}`;
  const existing = await request(readURL, {}, bucketName !== pub);
  if (existing.ok) {
    if (hash(Buffer.from(await existing.arrayBuffer())) !== sha256)
      throw Error("Existing object checksum mismatch.");
  } else {
    await existing.arrayBuffer();
    if (![400, 404].includes(existing.status))
      throw Error(`Object lookup ${existing.status}`);
    if (bytes.length > 6 * 1024 * 1024)
      await resumable(bucketName, path, bytes, mime);
    else {
      const r = await request(`object/${bucketName}/${path}`, {
        method: "POST",
        headers: {
          "Content-Type": mime,
          "Cache-Control": "public, max-age=31536000, immutable",
          "x-upsert": "false",
        },
        body: bytes,
      });
      if (!r.ok) throw Error(`Object upload ${r.status}`);
    }
    const checked = await request(readURL, {}, bucketName !== pub);
    if (
      !checked.ok ||
      hash(Buffer.from(await checked.arrayBuffer())) !== sha256
    )
      throw Error("Uploaded object failed checksum verification.");
  }
  uploadedCount++;
  if (uploadedCount % 15 === 0)
    console.log(`Verified ${uploadedCount} storage objects`);
  return {
    bucket: bucketName,
    path,
    sha256,
    bytes: bytes.length,
    mimeType: mime,
    ...(bucketName === pub ? { url: publicURL } : {}),
  };
}
const pool = createPool(config),
  editor = createPool(config, true);
try {
  await assertDatabaseIdentity(pool, config);
  const product = (
    await pool.query("SELECT id,code FROM products WHERE legacy_design_id=1")
  ).rows[0];
  if (!product || !["VZH-000001", "VI-01-0001"].includes(product.code))
    throw Error("Unexpected first product identity.");
  await bucket(pub, true, ["image/webp", "font/woff2", "application/json"]);
  await bucket(priv, false, ["application/zip"]);
  const sourceArchive = {
    ...(await upload(archive, "application/zip", priv, ".zip")),
    filename: "VI-01-0001.psd",
    sourceSha256: sourceHash,
    sourceBytes: psd.length,
    encoding: "zip",
  };
  const denied = await request(
    `${origin}/storage/v1/object/public/${priv}/${sourceArchive.path}`,
    {},
    false,
  );
  if (denied.ok) throw Error("Private source unexpectedly public.");
  await denied.arrayBuffer();
  const aliases = [],
    legacyAssets = {},
    newAssets = {};
  for (const [directory, assets, legacy] of [
    ["tests/fixtures/invitation-legacy", legacyAssets, true],
    [webPath, newAssets, false],
  ]) {
    for (const name of (await readdir(directory)).sort()) {
      const ext = extname(name);
      if (![".webp", ".woff2"].includes(ext)) continue;
      const asset = await upload(
        await readFile(resolve(directory, name)),
        ext === ".webp" ? "image/webp" : "font/woff2",
        pub,
        ext,
      );
      assets[name] = asset;
      if (legacy)
        aliases.push({
          ...asset,
          path: `/assets/invitations/invitation-0001/${name}`,
        });
    }
  }
  const legacy = JSON.parse(
    await readFile("tests/fixtures/invitation-legacy/template.json", "utf8"),
  );
  const current = JSON.parse(
    await readFile(resolve(webPath, "template.json"), "utf8"),
  );
  function remap(doc, assets) {
    for (const page of [doc, ...doc.pages])
      for (const layer of page.layers)
        if (layer.type === "image") {
          const asset = assets[basename(layer.src)];
          if (!asset) throw Error("Missing artwork layer.");
          layer.src = asset.url;
        }
  }
  remap(legacy, legacyAssets);
  remap(current, newAssets);
  if (
    current.layers.length !== 23 ||
    current.pages.length !== 1 ||
    current.pages[0].layers.length !== 55
  )
    throw Error("Unexpected exported page/layer count.");
  const template = await upload(
    Buffer.from(JSON.stringify(current)),
    "application/json",
    pub,
    ".json",
  );
  newAssets["template.json"] = template;
  const oldTemplate = await upload(
    Buffer.from(JSON.stringify(legacy)),
    "application/json",
    pub,
    ".json",
  );
  aliases.push({
    ...oldTemplate,
    path: "/assets/invitations/invitation-0001/template.json",
  });
  const oldCover = await upload(
    await readFile("tests/fixtures/invitation-legacy-cover.webp"),
    "image/webp",
    pub,
    ".webp",
  );
  aliases.push({
    ...oldCover,
    path: "/assets/vow-and-bloom/silk-and-temple.webp",
  });
  const client = await editor.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT id FROM products WHERE id=$1 FOR UPDATE", [
      product.id,
    ]);
    for (const [rev, doc, assets, archive] of [
      ["legacy-v1", legacy, legacyAssets, null],
      [revision, current, newAssets, sourceArchive],
    ]) {
      await client.query(
        "INSERT INTO product_template_revisions(product_id,revision,document,assets,source_archive) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING",
        [product.id, rev, doc, assets, archive],
      );
      const saved = (
        await client.query(
          "SELECT document FROM product_template_revisions WHERE product_id=$1 AND revision=$2",
          [product.id, rev],
        )
      ).rows[0].document;
      // jsonb normalizes key ordering; compare semantic JSON recursively via PostgreSQL.
      const matching = (
        await client.query(
          "SELECT document=$3::jsonb AS ok FROM product_template_revisions WHERE product_id=$1 AND revision=$2",
          [product.id, rev, doc],
        )
      ).rows[0].ok;
      if (!saved || !matching)
        throw Error(
          "Immutable revision differs from the prepared publication.",
        );
    }
    for (const a of aliases)
      await client.query(
        "INSERT INTO catalogue_asset_aliases(path,target_url,sha256) VALUES($1,$2,$3) ON CONFLICT(path) DO NOTHING",
        [a.path, a.url, a.sha256],
      );
    await client.query(
      "UPDATE products SET code='VI-01-0001',preview_image=$2,metadata=metadata || $3::jsonb,updated_at=now() WHERE id=$1",
      [
        product.id,
        newAssets["cover.webp"].url,
        {
          templateRevision: revision,
          pageCount: 2,
          coverAsset: newAssets["cover.webp"],
        },
      ],
    );
    await client.query(
      "UPDATE product_variants SET sku='VI-01-0001-DIGITAL' WHERE product_id=$1 AND is_default",
      [product.id],
    );
    await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    client.release();
  }
  await writeFile(
    resolve(webPath, "../publication.json"),
    JSON.stringify(
      {
        productId: product.id,
        revision,
        sourceArchive,
        templateURL: template.url,
        verifiedObjects: uploadedCount,
      },
      null,
      2,
    ),
  );
  console.log(
    JSON.stringify({
      published: true,
      environment: "staging",
      code: "VI-01-0001",
      revision,
      pages: 2,
      verifiedObjects: uploadedCount,
      sourcePrivate: true,
    }),
  );
} finally {
  await pool.end();
  await editor.end();
}
