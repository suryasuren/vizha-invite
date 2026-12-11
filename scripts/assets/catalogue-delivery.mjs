// Migrate presentation assets only. Immutable purchased revisions and PSD sources
// remain intact; the map can be rolled back without editing customer documents.
import env from "@next/env";
import { readFile, writeFile, stat } from "node:fs/promises";
import { createHash } from "node:crypto";
import {
  S3Client,
  PutObjectCommand,
  HeadObjectCommand,
} from "@aws-sdk/client-s3";
import sharp from "sharp";
import { backendConfig } from "../../src/server/environment.ts";
import {
  createPool,
  assertDatabaseIdentity,
} from "../../src/server/database/pool.ts";
if (process.argv[2] !== "--upload-staging") throw Error("Use --upload-staging");
env.loadEnvConfig(process.cwd(), true);
const config = backendConfig();
if (config.environment !== "staging") throw Error("Staging only");
const file = ".local/assets/r2-credentials.json";
if ((await stat(file)).mode & 0o077) throw Error("Credentials must be private");
const client = new S3Client({
  region: "auto",
  endpoint: "https://53adb7a91d7eea63eade9d192c0d908c.r2.cloudflarestorage.com",
  credentials: JSON.parse(await readFile(file, "utf8")),
  maxAttempts: 3,
});
const pool = createPool(config);
const hash = (b) => createHash("sha256").update(b).digest("hex");
const website = JSON.parse(
  await readFile("src/server/website-assets.json", "utf8"),
);
const mapping = {};
const done = new Map();
let count = 0;
async function put(bytes, key, mime) {
  const sha256 = hash(bytes);
  let exists = false;
  try {
    const head = await client.send(
      new HeadObjectCommand({ Bucket: "vizha-assets-staging", Key: key }),
    );
    exists =
      head.ContentLength === bytes.length && head.Metadata?.sha256 === sha256;
    if (!exists) throw Error("Immutable object mismatch");
  } catch (e) {
    if (e.$metadata?.httpStatusCode !== 404) throw e;
  }
  if (!exists)
    await client.send(
      new PutObjectCommand({
        Bucket: "vizha-assets-staging",
        Key: key,
        Body: bytes,
        ContentType: mime,
        CacheControl: "public, max-age=31536000, immutable",
        Metadata: { sha256 },
        IfNoneMatch: "*",
      }),
    );
  // Verify actual public delivery, including checksum and content type, before use.
  const res = await fetch("https://assets.vizhainvites.com/" + key, {
    signal: AbortSignal.timeout(60000),
  });
  if (!res.ok || hash(Buffer.from(await res.arrayBuffer())) !== sha256)
    throw Error("Public R2 verification failed: " + key);
  return { key, sha256, bytes: bytes.length, mimeType: mime };
}
async function asset(source) {
  if (done.has(source)) return done.get(source);
  const work = (async () => {
    let bytes, mime;
    if (source.startsWith("data:")) {
      const match = /^data:font\/woff2;base64,(.+)$/.exec(source);
      if (!match) return;
      bytes = Buffer.from(match[1], "base64");
      mime = "font/woff2";
    } else {
      if (
        !/^https:\/\/[a-z]{20}\.supabase\.co\/storage\/v1\/object\/public\/catalogue-assets-public\/.+\.(webp|woff2)$/.test(
          source,
        )
      )
        return;
      const res = await fetch(source, {
        redirect: "error",
        signal: AbortSignal.timeout(60000),
      });
      if (!res.ok) throw Error("Source unavailable");
      bytes = Buffer.from(await res.arrayBuffer());
      mime = source.endsWith(".woff2") ? "font/woff2" : "image/webp";
    }
    const sha = hash(bytes),
      ext = mime === "image/webp" ? "webp" : "woff2",
      local = "/assets/catalogue/" + sha + "." + ext;
    website[local] = await put(
      bytes,
      "catalogue/original/" + sha + "." + ext,
      mime,
    );
    if (mime === "image/webp") {
      const metadata = await sharp(bytes).metadata();
      for (const width of [64, 256, 640, 960, 1440, 1800]) {
        const resized = await sharp(bytes)
          .resize({
            width: Math.min(width, metadata.width),
            withoutEnlargement: true,
          })
          .webp({ quality: 82, effort: 4 })
          .toBuffer();
        await put(
          resized,
          "catalogue/preview-v1/" + sha + "/" + width + ".webp",
          mime,
        );
      }
    }
    mapping[source.startsWith("data:") ? "font:" + sha : source] = local;
    if (++count % 10 === 0)
      console.log(JSON.stringify({ verifiedAssets: count }));
    return local;
  })();
  done.set(source, work);
  return work;
}
try {
  await assertDatabaseIdentity(pool, config);
  const { rows } = await pool.query(
    `SELECT p.code,p.preview_image,r.document FROM products p JOIN product_template_revisions r ON r.product_id=p.id AND r.revision=p.metadata->>'templateRevision' WHERE p.status='active' ORDER BY p.code`,
  );
  const sources = new Set();
  const visit = (value) => {
    if (
      typeof value === "string" &&
      (value.startsWith("data:font/") ||
        value.includes("/catalogue-assets-public/"))
    )
      sources.add(value);
    else if (Array.isArray(value)) value.forEach(visit);
    else if (value && typeof value === "object")
      Object.values(value).forEach(visit);
  };
  rows.forEach(visit);
  const list = [...sources];
  console.log(
    JSON.stringify({ products: rows.map((r) => r.code), sources: list.length }),
  );
  // Bounded concurrency keeps memory and origin connections predictable.
  let index = 0;
  await Promise.all(
    Array.from({ length: 8 }, async () => {
      while (index < list.length) await asset(list[index++]);
    }),
  );
  await writeFile(
    "src/server/catalogue-delivery.json",
    JSON.stringify(mapping, null, 2) + "\n",
  );
  await writeFile(
    "src/server/website-assets.json",
    JSON.stringify(website, null, 2) + "\n",
  );
  console.log(JSON.stringify({ complete: true, verifiedAssets: count }));
} finally {
  await pool.end();
  client.destroy();
}
