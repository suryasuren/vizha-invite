import { createHash } from "node:crypto";
import { readFile, realpath, writeFile, mkdir, stat } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { inventoryAssets } from "./inventory.mjs";

export const accountId = "53adb7a91d7eea63eade9d192c0d908c";
export const buckets = Object.freeze({
  public: "vizha-assets-staging",
  private: "vizha-sources-staging",
});
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");

// Recompute the inventory on every run; a saved manifest never authorizes a path.
export async function migrateAssets({
  root,
  storage,
  checkpoint = async () => {},
}) {
  const base = await realpath(root);
  const inventory = await inventoryAssets(base);
  const results = [];
  for (const object of inventory.objects) {
    const filename = await realpath(path.join(base, object.source));
    const allowedRoot = path.join(
      base,
      object.visibility === "public" ? "public/assets" : "design-assets",
    );
    if (!filename.startsWith(`${allowedRoot}${path.sep}`))
      throw Error("Asset escaped its inventory root");
    const bytes = await readFile(filename);
    if (bytes.length !== object.bytes || digest(bytes) !== object.sha256)
      throw Error("Asset changed after inventory");
    const bucket = buckets[object.visibility];
    let remote = await storage.get(bucket, object.key, object.bytes);
    const existed = remote !== null;
    if (!existed) {
      await storage.put(bucket, object.key, bytes, {
        contentType: object.mimeType,
        cacheControl:
          object.visibility === "public"
            ? "public, max-age=31536000, immutable"
            : "private, no-store",
        sha256: object.sha256,
      });
      remote = await storage.get(bucket, object.key, object.bytes);
    }
    if (
      !remote ||
      remote.length !== object.bytes ||
      digest(remote) !== object.sha256
    )
      throw Error(`Remote verification failed: ${object.source}`);
    results.push({
      ...object,
      bucket,
      verifiedAt: new Date().toISOString(),
      uploaded: !existed,
    });
    await checkpoint({
      version: 1,
      accountId,
      complete: false,
      expectedFiles: inventory.objects.length,
      objects: results,
    });
  }
  const result = {
    version: 1,
    accountId,
    complete: true,
    expectedFiles: inventory.objects.length,
    summary: inventory.summary,
    objects: results,
  };
  await checkpoint(result);
  return result;
}

async function main() {
  if (process.argv.length !== 3 || process.argv[2] !== "--upload-staging")
    throw Error(
      "Use --upload-staging to upload and verify the staging inventory",
    );
  const directory = path.resolve(".local/assets");
  const credentialFile = path.join(directory, "r2-credentials.json");
  const info = await stat(credentialFile);
  if ((info.mode & 0o077) !== 0)
    throw Error("R2 credential file must have mode 0600");
  const credentials = JSON.parse(await readFile(credentialFile, "utf8"));
  if (
    !/^[a-f0-9]{32}$/.test(credentials.accessKeyId) ||
    !/^[a-f0-9]{64}$/.test(credentials.secretAccessKey)
  )
    throw Error("Invalid R2 credential format");
  const { S3Client, GetObjectCommand, PutObjectCommand } =
    await import("@aws-sdk/client-s3");
  const client = new S3Client({
    region: "auto",
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials,
    maxAttempts: 2,
  });
  const storage = {
    async get(Bucket, Key, expectedBytes) {
      let response;
      try {
        response = await client.send(new GetObjectCommand({ Bucket, Key }), {
          abortSignal: AbortSignal.timeout(60000),
        });
      } catch (error) {
        if (error.name === "NoSuchKey") return null;
        throw error;
      }
      if (response.ContentLength !== expectedBytes) {
        response.Body.destroy();
        throw Error("Remote object length mismatch");
      }
      const chunks = [];
      let length = 0;
      for await (const chunk of response.Body) {
        length += chunk.length;
        if (length > expectedBytes) {
          response.Body.destroy();
          throw Error("Remote object exceeded expected size");
        }
        chunks.push(chunk);
      }
      return Buffer.concat(chunks);
    },
    async put(Bucket, Key, Body, metadata) {
      try {
        await client.send(
          new PutObjectCommand({
            Bucket,
            Key,
            Body,
            ContentType: metadata.contentType,
            CacheControl: metadata.cacheControl,
            Metadata: { sha256: metadata.sha256 },
            IfNoneMatch: "*",
          }),
          { abortSignal: AbortSignal.timeout(120000) },
        );
      } catch (error) {
        // Another run may have uploaded the same immutable key. Always verify it.
        if (error.$metadata?.httpStatusCode !== 412) throw error;
      }
    },
  };
  try {
    await mkdir(directory, { recursive: true, mode: 0o700 });
    const result = await migrateAssets({
      root: process.cwd(),
      storage,
      checkpoint: async (data) => {
        await writeFile(
          path.join(directory, "r2-verified.json"),
          `${JSON.stringify(data, null, 2)}\n`,
          { mode: 0o600 },
        );
        if (data.objects.length % 25 === 0 || data.complete)
          console.log(
            JSON.stringify({
              verified: data.objects.length,
              total: data.expectedFiles,
              complete: data.complete,
            }),
          );
      },
    });
    console.log(
      JSON.stringify({ complete: result.complete, summary: result.summary }),
    );
  } finally {
    client.destroy();
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main().catch(() => {
    console.error(
      "R2 migration stopped. No local files were deleted; retain the verification checkpoint and inspect credentials, connectivity and object integrity before retrying.",
    );
    process.exitCode = 1;
  });
}
