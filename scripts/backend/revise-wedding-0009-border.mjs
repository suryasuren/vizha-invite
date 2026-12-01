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
if (!sourcePath || !webPath || basename(sourcePath) !== "VI-01-0009.psd")
  throw Error(
    "Pass the component-editable VI-01-0009.psd and generated web directory.",
  );
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const psd = await readFile(sourcePath);
if (psd.toString("ascii", 0, 4) !== "8BPS") throw Error("Invalid PSD header.");
const sourceHash = hash(psd),
  revision = sourceHash;
const partsPath = resolve(webPath, "../source-parts");
const manifest = JSON.parse(
  await readFile(resolve(partsPath, "manifest.json"), "utf8"),
);
if (
  manifest.sourceSha256 !== sourceHash ||
  manifest.sourceBytes !== psd.length ||
  manifest.parts.length !== 2
)
  throw Error("Source archive manifest mismatch.");
execFileSync("python3", [
  "-c",
  `import sys,json,zipfile,hashlib,pathlib
p=pathlib.Path(sys.argv[1]);m=json.loads((p/'manifest.json').read_text());h=hashlib.sha256();offset=0
for part in m['parts']:
 with zipfile.ZipFile(p/part['archive']) as z:data=z.read(part['entry'])
 assert part['offset']==offset and len(data)==part['uncompressedBytes']
 assert hashlib.sha256(data).hexdigest()==part['uncompressedSha256']
 h.update(data);offset+=len(data)
assert h.hexdigest()==sys.argv[2] and offset==m['sourceBytes']
with zipfile.ZipFile(p/'VI-01-0009-source-index.zip','w',zipfile.ZIP_DEFLATED) as z:
 z.write(p/'manifest.json','manifest.json')
 z.write(p/'RESTORE.py','RESTORE.py')
`,
  partsPath,
  sourceHash,
]);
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
    path = `products/VI-01-0009/${sha256}${extension}`;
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
  const existing = (
    await pool.query(
      "SELECT id,legacy_design_id,metadata FROM products WHERE code='VI-01-0009'",
    )
  ).rows[0];
  if (existing && existing.legacy_design_id !== 9)
    throw Error("Product identity mismatch");
  if (
    (
      await pool.query(
        "SELECT 1 FROM products WHERE legacy_design_id=9 AND code<>'VI-01-0009'",
      )
    ).rowCount
  )
    throw Error("Editor design ID already assigned");
  if (!existing || ![revision, "c3a5542dfe225699ad88a13f81d81be400406a7a5660d0f5281706e809a6c64d"].includes(existing.metadata?.templateRevision))
    throw Error("VI-01-0009 is already assigned to a different source revision.");
  const current = JSON.parse(
    await readFile(resolve(webPath, "template.json"), "utf8"),
  );
  const pages = [current, ...current.pages],
    layers = pages.flatMap((p) => p.layers);
  if (
    current.design !== 9 ||
    pages.length !== 1 ||
    layers.length !== 26 ||
    layers.filter((l) => l.type === "text").length !== 12 ||
    layers.some((l) => l.hidden || l.locked)
  )
    throw Error("Invalid final wedding template");
  if (!layers.some((l) => l.text === "கார்த்திகேயன்"))
    throw Error("Final groom name missing");
  await bucket(pub, true, ["image/webp", "font/woff2", "application/json"]);
  await bucket(priv, false, ["application/zip"]);
  const parts = [];
  for (const part of manifest.parts) {
    const bytes = await readFile(resolve(partsPath, part.archive));
    if (bytes.length > 50 * 1024 * 1024) throw Error("Archive part too large");
    parts.push({
      ...(await upload(bytes, "application/zip", priv, ".zip")),
      filename: part.archive,
      entry: part.entry,
      offset: part.offset,
      uncompressedBytes: part.uncompressedBytes,
      uncompressedSha256: part.uncompressedSha256,
    });
    console.log(
      "Verified private PSD archive part " +
        parts.length +
        " of " +
        manifest.parts.length,
    );
  }
  const index = await upload(
    await readFile(resolve(partsPath, "VI-01-0009-source-index.zip")),
    "application/zip",
    priv,
    ".zip",
  );
  const sourceArchive = {
    ...index,
    encoding: "zip-parts",
    filename: "VI-01-0009.psd",
    sourceSha256: sourceHash,
    sourceBytes: psd.length,
    parts,
  };
  const denied = await request(
    `${origin}/storage/v1/object/public/${priv}/${index.path}`,
    {},
    false,
  );
  if (denied.ok) throw Error("PSD archive must be private");
  await denied.arrayBuffer();
  const assets = {};
  for (const name of (await readdir(webPath)).sort())
    if (extname(name) === ".webp")
      assets[name] = await upload(
        await readFile(resolve(webPath, name)),
        "image/webp",
        pub,
        ".webp",
      );
  for (const layer of layers)
    if (layer.type === "image") {
      const a = assets[basename(layer.src)];
      if (!a) throw Error("Missing layer asset");
      layer.src = a.url;
    }
  const template = await upload(
    Buffer.from(JSON.stringify(current)),
    "application/json",
    pub,
    ".json",
  );
  assets["template.json"] = template;
  const c = await editor.connect();
  let productId;
  try {
    await c.query("BEGIN");
    await c.query(
      "SELECT pg_advisory_xact_lock(hashtext('catalogue:VI-01-0009'))",
    );
    const previous = (await c.query("SELECT metadata->>'templateRevision' AS revision FROM products WHERE code='VI-01-0009' FOR UPDATE")).rows[0];
    if (!previous || ![revision, "c3a5542dfe225699ad88a13f81d81be400406a7a5660d0f5281706e809a6c64d"].includes(previous.revision)) throw Error("Concurrent revision changed; refusing to overwrite");
    productId = (
      await c.query(
        `INSERT INTO products(legacy_design_id,type_id,code,slug,name,description,status,template_key,preview_image,metadata,published_at)
   SELECT 9,id,'VI-01-0009','vi-01-0009','VI-01-0009',
   'A refined Tamil wedding invitation featuring a painted Murugan and Valli garden scene, ivory paper, maroon calligraphy and antique-gold borders. Editable Tamil wording and individually movable decorative and illustration layers.',
   'active','invitation-0009',$1,$2::jsonb,now() FROM product_types WHERE code='digital-e-invitation'
   ON CONFLICT(code) DO UPDATE SET name=EXCLUDED.name,description=EXCLUDED.description,status='active',template_key=EXCLUDED.template_key,preview_image=EXCLUDED.preview_image,metadata=products.metadata||EXCLUDED.metadata,updated_at=now(),published_at=coalesce(products.published_at,now()) RETURNING id`,
        [
          assets["cover.webp"].url,
          {
            languages: ["ta"],
            pageCount: 1,
            collection: "illustrated",
            searchTerms:
              "Tamil illustrated wedding Murugan Valli temple garden Karthikeyan Pavithra திருமணம் முருகன் வள்ளி கார்த்திகேயன் பவித்ரா VI-01-0009",
            templateRevision: revision,
            coverAsset: assets["cover.webp"],
            componentEditable: true,
          },
        ],
      )
    ).rows[0].id;
    await c.query(
      `INSERT INTO product_variants(product_id,sku,name,is_default,unit_amount) SELECT $1,'VI-01-0009-DIGITAL','Digital invitation',true,v.unit_amount FROM product_variants v JOIN products p ON p.id=v.product_id WHERE p.code='VI-01-0001' AND v.is_default ON CONFLICT(sku) DO NOTHING`,
      [productId],
    );
    const linked = await c.query(
      "INSERT INTO product_category_links(product_id,category_id) SELECT $1,id FROM product_categories WHERE slug='wedding' AND status='active' ON CONFLICT DO NOTHING RETURNING category_id",
      [productId],
    );
    if (
      !linked.rowCount &&
      !(
        await c.query(
          "SELECT 1 FROM product_category_links l JOIN product_categories t ON t.id=l.category_id WHERE l.product_id=$1 AND t.slug='wedding'",
          [productId],
        )
      ).rowCount
    )
      throw Error("Wedding category unavailable");
    await c.query(
      "INSERT INTO product_template_revisions(product_id,revision,document,assets,source_archive) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING",
      [productId, revision, current, assets, sourceArchive],
    );
    if (
      !(
        await c.query(
          "SELECT document=$3::jsonb AS ok FROM product_template_revisions WHERE product_id=$1 AND revision=$2",
          [productId, revision, current],
        )
      ).rows[0]?.ok
    )
      throw Error("Immutable revision mismatch");
    await c.query("COMMIT");
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
  }
  const receipt = {
    published: true,
    environment: config.environment,
    code: "VI-01-0009",
    productId,
    revision,
    templateURL: template.url,
    sourceArchive,
    verifiedObjects: uploadedCount,
    editableLayers: layers.length,
    pages: 1,
  };
  await writeFile(
    resolve(webPath, "../publication.json"),
    JSON.stringify(receipt, null, 2),
  );
  console.log(
    JSON.stringify({
      published: true,
      environment: config.environment,
      code: "VI-01-0009",
      pages: 1,
      editableLayers: layers.length,
      verifiedObjects: uploadedCount,
    }),
  );
} finally {
  await pool.end();
  await editor.end();
}
