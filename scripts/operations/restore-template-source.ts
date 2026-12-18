// Recovery for an old local-only staging source. A filename or design code
// alone never proves that the replacement is the same original.
import nextEnv from "@next/env";
import { createHash } from "node:crypto";
import { open } from "node:fs/promises";
import { constants } from "node:fs";
import { backendConfig } from "../../src/server/environment";
import {
  assertDatabaseIdentity,
  createPool,
} from "../../src/server/database/pool";
import { assertDatabaseSchema } from "../../src/server/database/schema";
import { TEMPLATE_CHUNK_BYTES } from "../../src/features/admin/contracts";
import { templateStorage, digest } from "../../src/server/admin/storage";
import { verifyPSD } from "../../src/server/admin/source-verification";
import { readTemplatePart } from "../../src/server/admin/templates";

nextEnv.loadEnvConfig(process.cwd(), true);
const [code, filename, mode] = process.argv.slice(2);
if (
  !/^VI-01-\d{4}$/.test(code) ||
  !filename?.toLowerCase().endsWith(".psd") ||
  !["--check", "--apply"].includes(mode) ||
  process.argv.length !== 5
)
  throw Error(
    "Expected VI-01-NNNN, a private PSD path and --check or --apply.",
  );
const config = backendConfig();
if (config.environment !== "staging") throw Error("Staging recovery only.");
const storage = templateStorage(config),
  pool = createPool(config);
try {
  if (!storage.scope.startsWith("s3:"))
    throw Error("Configure private cloud storage first.");
  await assertDatabaseIdentity(pool, config);
  await assertDatabaseSchema(pool);
  const source = (
    await pool.query(
      `SELECT u.id,u.bytes,u.parts,u.storage_scope,u.preparation->>'sourceSha256' AS sha,
   position(u.storage_scope in u.preparation::text)>0 AS depends_on_local
   FROM admin_template_uploads u JOIN products p ON p.id=u.product_id
   WHERE p.code=$1 AND u.state='complete'`,
      [code],
    )
  ).rows[0];
  if (
    !source?.storage_scope.startsWith("local:") ||
    !source.sha ||
    source.depends_on_local
  )
    throw Error(
      "Expected a local-only source with a trusted digest and no local artwork dependencies.",
    );
  const file = await open(
    filename,
    constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
  );
  try {
    const stat = await file.stat();
    if (!stat.isFile() || stat.size !== source.bytes)
      throw Error("File size mismatch.");
    const count = Math.ceil(source.bytes / TEMPLATE_CHUNK_BYTES);
    async function readPart(i: number) {
      const offset = i * TEMPLATE_CHUNK_BYTES;
      const chunk = Buffer.alloc(
        Math.min(TEMPLATE_CHUNK_BYTES, source.bytes - offset),
      );
      const expected = source.parts[i];
      if (
        !expected ||
        chunk.length !== expected.bytes ||
        (await file.read(chunk, 0, chunk.length, offset)).bytesRead !==
          chunk.length ||
        digest(chunk) !== expected.sha256
      )
        throw Error("Source chunk mismatch.");
      return chunk;
    }
    const hash = createHash("sha256");
    for (let i = 0; i < count; i++) hash.update(await readPart(i));
    if (
      hash.digest("hex") !== source.sha ||
      Object.keys(source.parts).length !== count
    )
      throw Error("Source digest mismatch.");
    const manifest = { ...source, source_sha256: source.sha };
    await verifyPSD({ ...storage, read: (_, i) => readPart(i) }, manifest);
    console.log(code, "verified original bytes, format and antivirus.");
    if (mode === "--apply") {
      for (let start = 0; start < count; start += 4) {
        await Promise.all(
          Array.from({ length: Math.min(4, count - start) }, async (_, j) => {
            const part = start + j;
            await storage.put(source.id, part, await readPart(part));
          }),
        );
      }
      await verifyPSD(storage, manifest);
      const updated = await pool.query(
        `UPDATE admin_template_uploads SET storage_scope=$2,source_sha256=$3,verified_at=now()
      WHERE id=$1 AND state='complete' AND storage_scope=$4 AND parts=$5::jsonb AND bytes=$6
      AND preparation->>'sourceSha256'=$3 AND position(storage_scope in preparation::text)=0`,
        [
          source.id,
          storage.scope,
          source.sha,
          source.storage_scope,
          source.parts,
          source.bytes,
        ],
      );
      if (updated.rowCount !== 1)
        throw Error("Source changed. Recheck the template.");
      await readTemplatePart(pool, storage, source.id, 0);
      await readTemplatePart(pool, storage, source.id, count - 1);
      console.log(
        code,
        "storage reference restored and private reads verified.",
      );
    }
  } finally {
    await file.close();
  }
} finally {
  storage.close();
  await pool.end();
}
