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
if (!sourcePath || !webPath || basename(sourcePath) !== "VI-01-0004.psd")
  throw Error(
    "Pass the component-editable VI-01-0004.psd and generated web directory.",
  );
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const psd = await readFile(sourcePath);
if (psd.toString("ascii", 0, 4) !== "8BPS") throw Error("Invalid PSD header.");
const sourceHash = hash(psd),
  revision = sourceHash;
const zipPath = resolve(webPath, "../VI-01-0004.zip");
execFileSync("python3", [
  "-c",
  `import zipfile,sys,hashlib
with zipfile.ZipFile(sys.argv[2],'w',zipfile.ZIP_DEFLATED,compresslevel=9) as z:z.write(sys.argv[1],'VI-01-0004.psd')
with zipfile.ZipFile(sys.argv[2]) as z:
 assert hashlib.sha256(z.read('VI-01-0004.psd')).hexdigest()==sys.argv[3]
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
    path = `products/VI-01-0004/${sha256}${extension}`;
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
      "SELECT id,legacy_design_id FROM products WHERE code='VI-01-0004'",
    )
  ).rows[0];
  if (existing && existing.legacy_design_id !== 4)
    throw Error("Unexpected existing product identity.");
  const collision = (
    await pool.query(
      "SELECT code FROM products WHERE legacy_design_id=4 AND code<>'VI-01-0004'",
    )
  ).rows[0];
  if (collision) throw Error("Editor ID 4 is already assigned.");
  const current = JSON.parse(
    await readFile(resolve(webPath, "template.json"), "utf8"),
  );
  if (
    current.design !== 4 ||
    current.pages?.length !== 0 ||
    current.layers.length !== 33 ||
    current.layers.filter((l) => l.type === "text").length !== 15 ||
    current.layers.some((l) => l.locked || l.hidden)
  )
    throw Error("Invalid editable engagement template.");
  const names = new Set(current.layers.map((l) => l.label));
  for (const name of [
    "Rose & jasmine | original floral header",
    "Rose & jasmine | lower-left bouquet",
    "Fictional engaged couple | replaceable artwork",
    "Engagement ring | left",
    "Engagement ring | right",
  ])
    if (!names.has(name)) throw Error("Missing editable component: " + name);
  const address = current.layers.find(
    (l) => l.label === "Address | editable sample",
  );
  if (!address || address.text !== "அவிநாசி சாலை, கோயம்புத்தூர்")
    throw Error("Approved single-line address missing");
  await bucket(pub, true, ["image/webp", "font/woff2", "application/json"]);
  await bucket(priv, false, ["application/zip"]);
  const sourceArchive = {
    ...(await upload(archive, "application/zip", priv, ".zip")),
    filename: "VI-01-0004.psd",
    sourceSha256: sourceHash,
    sourceBytes: psd.length,
    encoding: "zip",
  };
  const denied = await request(
    `${origin}/storage/v1/object/public/${priv}/${sourceArchive.path}`,
    {},
    false,
  );
  if (denied.ok) throw Error("Private PSD archive unexpectedly public.");
  await denied.arrayBuffer();
  const assets = {};
  for (const name of (await readdir(webPath)).sort()) {
    if (extname(name) !== ".webp") continue;
    assets[name] = await upload(
      await readFile(resolve(webPath, name)),
      "image/webp",
      pub,
      ".webp",
    );
  }
  for (const layer of current.layers) {
    if (layer.type === "image") {
      const asset = assets[basename(layer.src)];
      if (!asset) throw Error("Missing layer asset " + layer.src);
      layer.src = asset.url;
    }
  }
  const template = await upload(
    Buffer.from(JSON.stringify(current)),
    "application/json",
    pub,
    ".json",
  );
  assets["template.json"] = template;
  const client = await editor.connect();
  let productId;
  try {
    await client.query("BEGIN");
    await client.query(
      "SELECT pg_advisory_xact_lock(hashtext('catalogue:VI-01-0004'))",
    );
    const result = await client.query(
      `INSERT INTO products(legacy_design_id,type_id,code,slug,name,description,status,template_key,preview_image,metadata,published_at)
      SELECT 4,id,'VI-01-0004','rose-and-jasmine-engagement','Rose & Jasmine',
      'A romantic Tamil engagement invitation with rose and jasmine florals, a fictional South Indian couple and delicate typography. Editable wording, illustrations and decorative elements.',
      'active','invitation-0004',$1,$2::jsonb,now() FROM product_types WHERE code='digital-e-invitation'
      ON CONFLICT(code) DO UPDATE SET name=EXCLUDED.name,description=EXCLUDED.description,status='active',template_key=EXCLUDED.template_key,preview_image=EXCLUDED.preview_image,metadata=products.metadata||EXCLUDED.metadata,updated_at=now(),published_at=coalesce(products.published_at,now()) RETURNING id`,
      [
        assets["cover.webp"].url,
        {
          languages: ["ta"],
          pageCount: 1,
          collection: "floral",
          searchTerms:
            "Tamil engagement nichayathartham rose jasmine Mugilan Nila முகிலன் நிலா நிச்சயதார்த்தம்",
          templateRevision: revision,
          coverAsset: assets["cover.webp"],
          componentEditable: true,
        },
      ],
    );
    productId = result.rows[0].id;
    await client.query(
      `INSERT INTO product_variants(product_id,sku,name,is_default,unit_amount)
      SELECT $1,'VI-01-0004-DIGITAL','Digital invitation',true,v.unit_amount FROM product_variants v JOIN products p ON p.id=v.product_id WHERE p.code='VI-01-0001' AND v.is_default
      ON CONFLICT(sku) DO NOTHING`,
      [productId],
    );
    await client.query(
      "INSERT INTO product_category_links(product_id,category_id) SELECT $1,id FROM product_categories WHERE slug='engagement' AND status='active' ON CONFLICT DO NOTHING",
      [productId],
    );
    if (
      !(
        await client.query(
          "SELECT 1 FROM product_category_links l JOIN product_categories c ON c.id=l.category_id WHERE l.product_id=$1 AND c.slug='engagement' AND c.status='active'",
          [productId],
        )
      ).rowCount
    )
      throw Error("Engagement category unavailable");
    await client.query(
      "INSERT INTO product_template_revisions(product_id,revision,document,assets,source_archive) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING",
      [productId, revision, current, assets, sourceArchive],
    );
    const same = (
      await client.query(
        "SELECT document=$3::jsonb AS ok FROM product_template_revisions WHERE product_id=$1 AND revision=$2",
        [productId, revision, current],
      )
    ).rows[0]?.ok;
    if (!same) throw Error("Immutable template revision mismatch.");
    await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    client.release();
  }
  const receipt = {
    published: true,
    environment: config.environment,
    code: "VI-01-0004",
    productId,
    revision,
    templateURL: template.url,
    sourceArchive,
    verifiedObjects: uploadedCount,
    editableLayers: current.layers.length,
  };
  await writeFile(
    resolve(webPath, "../publication.json"),
    JSON.stringify(receipt, null, 2),
  );
  console.log(JSON.stringify(receipt));
} finally {
  await pool.end();
  await editor.end();
}
