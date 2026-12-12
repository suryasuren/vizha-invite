import { createHash } from "node:crypto";
import { mkdtemp, open, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { Pool } from "pg";
import { BackendError } from "../environment";
import { digest, type TemplateStorage } from "./storage";
import { createDocumentModel } from "../../features/studio/controller/studio-document-model.js";
import { readWebsiteAsset } from "../website-assets.js";
import { TEMPLATE_CHUNK_BYTES } from "../../features/admin/contracts";
import { importedDocument } from "../../features/personalization/imported-template.js";
import { approvedTranslations, recordEvent, type Actor } from "./translations";
import { assertDatabaseSchema } from "../database/schema";

const execute = promisify(execFile);
type Document = {
  name: string;
  layers: { type: string; src?: string }[];
  pages?: Document[];
  fonts?: { name: string; src: string }[];
  [key: string]: unknown;
};
type Asset = {
  sha256: string;
  bytes: number;
  mimeType: string;
  url: string;
  uploadId?: string;
  storageScope?: string;
};
export type Prepared = {
  revision: string;
  sourceSha256: string;
  preview: string;
  document: Document;
  assets: Record<string, Asset>;
};
function validatePrepared(raw: Document): Document {
  const model = createDocumentModel(),
    document = model.validate(raw) as unknown as Document | null;
  const pages = (d: Document) => [d, ...(d.pages || [])];
  if (
    !document ||
    pages(document).length !== pages(raw).length ||
    pages(document).some(
      (p, i) =>
        p.layers.length !== pages(raw)[i].layers.length ||
        (p.fonts?.length || 0) !== (pages(raw)[i].fonts || []).length,
    ) ||
    !pages(document).some((p) => p.layers.some((l) => l.type === "text"))
  )
    throw new BackendError(
      "The template is missing editable layers or supported fonts.",
      422,
      "TEMPLATE_PREPARATION",
    );
  return document;
}
export async function prepareTemplate(
  pool: Pool,
  storage: TemplateStorage,
  id: string,
) {
  const deadline = Date.now() + 150000;
  const remaining = () => {
    const milliseconds = deadline - Date.now();
    if (milliseconds <= 0)
      throw new BackendError(
        "Preparation timed out. Refresh the library before retrying.",
        408,
      );
    return milliseconds;
  };
  const client = await pool.connect();
  let locked = false;
  let directory: string | undefined;
  try {
    locked = (
      await client.query("SELECT pg_try_advisory_lock(889013360) AS locked")
    ).rows[0].locked;
    if (!locked)
      throw new BackendError(
        "Another template is being prepared. Please try again shortly.",
        409,
      );
    const source = (
      await client.query(
        "SELECT u.*,p.code,p.status FROM admin_template_uploads u JOIN products p ON p.id=u.product_id WHERE u.id=$1 AND u.state='complete'",
        [id],
      )
    ).rows[0];
    if (!source) throw new BackendError("Completed template not found.", 404);
    if (source.preparation) return { ok: true };
    if (source.status !== "draft")
      throw new BackendError("Only draft templates can be prepared.", 409);
    if (source.storage_scope !== storage.scope)
      throw new BackendError(
        "Template storage configuration does not match this file.",
        409,
      );
    directory = await mkdtemp(join(tmpdir(), "vizha-prepare-"));
    const file = await open(join(directory, "source.psd"), "wx", 0o600),
      hash = createHash("sha256");
    try {
      const count = Math.ceil(source.bytes / TEMPLATE_CHUNK_BYTES);
      for (let start = 0; start < count; start += 8) {
        remaining();
        const chunks = await Promise.all(
          Array.from(
            { length: Math.min(8, count - start) },
            async (_, offset) => {
              const part = start + offset,
                bytes = await storage.read(id, part),
                expected = source.parts[String(part)];
              if (
                !expected ||
                bytes.length !== expected.bytes ||
                digest(bytes) !== expected.sha256
              )
                throw new BackendError(
                  "The stored PSD failed its integrity check.",
                  409,
                );
              return bytes;
            },
          ),
        );
        for (const chunk of chunks) {
          hash.update(chunk);
          await file.writeFile(chunk);
        }
      }
    } finally {
      await file.close();
    }
    const sourceSha256 = hash.digest("hex");
    const known = (
      await client.query(
        "SELECT r.document,r.assets,p.preview_image FROM product_template_revisions r JOIN products p ON p.id=r.product_id WHERE r.source_archive->>'sourceSha256'=$1 AND r.revision=p.metadata->>'templateRevision' AND p.status='active' ORDER BY r.created_at DESC LIMIT 1",
        [sourceSha256],
      )
    ).rows[0];
    let document: Document, assets: Record<string, Asset>, preview: string;
    if (known) {
      document = structuredClone(known.document);
      assets = known.assets;
      preview = known.preview_image;
    } else {
      try {
        await execute(
          process.execPath,
          [
            "--max-old-space-size=768",
            resolve("src/server/admin/convert-psd.mjs"),
            directory,
          ],
          {
            timeout: Math.min(60000, remaining()),
            maxBuffer: 8192,
            killSignal: "SIGKILL",
            env: { PATH: process.env.PATH, NODE_ENV: "production" },
          },
        );
      } catch {
        const failure = await readFile(join(directory, "error.json"), "utf8")
          .then(JSON.parse)
          .catch(() => null);
        throw new BackendError(
          failure?.message ||
            "PSD preparation exceeded its resource limit or could not read this file. Simplify the PSD and try again.",
          422,
          "TEMPLATE_PREPARATION",
        );
      }
      const result = JSON.parse(
        await readFile(join(directory, "result.json"), "utf8"),
      );
      document = result.document;
      assets = {};
      for (const [hash, info] of Object.entries(result.assets) as [
        string,
        Asset,
      ][]) {
        if (!/^[a-f0-9]{64}$/.test(hash))
          throw Error("Invalid converter output");
        remaining();
        const bytes = await readFile(join(directory, hash + ".webp"));
        if (bytes.length !== info.bytes || digest(bytes) !== hash)
          throw Error("Converted artwork integrity mismatch");
        await storage.putDerived(id, hash, bytes);
        if (digest(await storage.readDerived(id, hash)) !== hash)
          throw Error("Stored artwork integrity mismatch");
        assets[hash] = {
          ...info,
          url: `/assets/admin-templates/${id}/${hash}.webp`,
          uploadId: id,
          storageScope: storage.scope,
        };
      }
      for (const layer of document.layers)
        if (layer.type === "image") layer.src = assets[layer.src!].url;
      remaining();
      document.fonts = await Promise.all(
        result.fonts.map(async (font: { name: string; path: string }) => ({
          name: font.name,
          src:
            "data:font/woff2;base64," +
            (await readWebsiteAsset(font.path)).toString("base64"),
        })),
      );
      preview = assets[result.cover].url;
    }
    remaining();
    document.name = source.name;
    document = validatePrepared(document);
    const revision = digest(
      Buffer.from(JSON.stringify({ sourceSha256, document, assets, preview })),
    );
    const prepared: Prepared = {
      revision,
      sourceSha256,
      document,
      assets,
      preview,
    };
    await client.query(
      "UPDATE admin_template_uploads SET preparation=$2,preparation_error=NULL WHERE id=$1",
      [id, JSON.stringify(prepared)],
    );
    return { ok: true };
  } catch (error) {
    if (locked && error instanceof BackendError && error.status === 422)
      await client.query(
        "UPDATE admin_template_uploads SET preparation_error=$2 WHERE id=$1 AND preparation IS NULL",
        [id, error.message.slice(0, 500)],
      );
    throw error;
  } finally {
    if (directory) await rm(directory, { recursive: true, force: true });
    if (locked) await client.query("SELECT pg_advisory_unlock(889013360)");
    client.release();
  }
}
async function readPublication(pool: Pool, id: string) {
  return (
    await pool.query(
      "SELECT u.preparation,p.status,p.metadata->>'templateRevision' AS live FROM admin_template_uploads u JOIN products p ON p.id=u.product_id WHERE u.id=$1 AND u.state='complete'",
      [id],
    )
  ).rows[0];
}
/**
 * Whether `revision` was already published with languages: the prepared
 * revision was then replaced by the merged one that went live.
 */
const publishedFrom = (
  row: Awaited<ReturnType<typeof readPublication>>,
  revision: string,
) =>
  row?.preparation?.baseRevision === revision &&
  row.status === "active" &&
  row.live === row.preparation.revision;

export async function publishTemplate(
  pool: Pool,
  id: string,
  revision: string,
  languages: string[] = [],
  origin = "",
  actor?: Actor,
) {
  const row = await readPublication(pool, id);
  if (publishedFrom(row, revision)) return { ok: true };
  const preparation = row?.preparation;
  if (!preparation || preparation.revision !== revision)
    throw new BackendError(
      "Prepare and review the latest template before publishing.",
      409,
    );
  validatePrepared(preparation.document);
  if (!languages.length) {
    await pool.query("SELECT publish_admin_template($1,$2)", [id, revision]);
    return { ok: true };
  }
  // Publishing languages needs this release's database (migration 015):
  // an older one would publish the template in its own language only.
  await assertDatabaseSchema(pool);
  const approved = await approvedTranslations(preparation, languages, origin);
  const document: Document = structuredClone(preparation.document);
  document.translations = approved.translations;
  document.addedFonts = approved.fonts.map((f) => f.name);
  document.fonts = [...(document.fonts || []), ...approved.fonts];
  // Every language must render as a complete document, and every page
  // must carry the translation fonts its text uses (the template's own
  // fonts are checked when it is prepared).
  const model = createDocumentModel();
  const pages = (d: Document) => [d, ...(d.pages || [])];
  const added = new Set(document.addedFonts as string[]);
  const original = pages(preparation.document);
  for (const language of [approved.from, ...approved.languages]) {
    const variant = model.validate(
      importedDocument({ language }, { templateDocument: document }),
    ) as unknown as Document | null;
    const complete =
      variant?.language === language &&
      pages(variant).length === original.length &&
      pages(variant).every(
        (page, i) =>
          page.layers.length === original[i].layers.length &&
          page.layers.every((layer) => {
            const font = (layer as { font?: string }).font || "";
            return (
              !added.has(font) ||
              (page.fonts || []).some((f) => f.name === font)
            );
          }),
      );
    if (!complete)
      throw new BackendError(
        `The ${language.toUpperCase()} version could not be built. Review it again.`,
        422,
      );
  }
  const assets = { ...preparation.assets, ...approved.covers };
  const languageList = [approved.from, ...approved.languages];
  const languageImages = {
    [approved.from]: preparation.preview,
    ...approved.languageImages,
  };
  const merged = digest(
    Buffer.from(
      JSON.stringify({
        sourceSha256: preparation.sourceSha256,
        document,
        assets,
        preview: preparation.preview,
        languages: languageList,
        languageImages,
      }),
    ),
  );
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const updated = await client.query(
      `UPDATE admin_template_uploads SET preparation = preparation || jsonb_build_object(
         'document',$3::jsonb,'assets',$4::jsonb,'revision',$5::text,'baseRevision',$2::text,
         'languages',$6::jsonb,'languageImages',$7::jsonb)
       WHERE id=$1 AND state='complete' AND preparation->>'revision'=$2`,
      [
        id,
        revision,
        JSON.stringify(document),
        JSON.stringify(assets),
        merged,
        JSON.stringify(languageList),
        JSON.stringify(languageImages),
      ],
    );
    if (updated.rowCount !== 1) {
      // A simultaneous request published it first: same outcome.
      await client.query("ROLLBACK");
      if (publishedFrom(await readPublication(pool, id), revision))
        return { ok: true };
      throw new BackendError(
        "Prepare and review the latest template before publishing.",
        409,
      );
    }
    await client.query("SELECT publish_admin_template($1,$2)", [id, merged]);
    for (const language of approved.languages)
      await recordEvent(client, {
        id,
        language,
        action: "published",
        actor: actor?.id || approved.approvals[language]!.id,
        revision: merged,
        detail: { approvedBy: approved.approvals[language] },
      });
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
  return { ok: true };
}
export async function templatePreview(pool: Pool, id: string) {
  const row = (
    await pool.query(
      "SELECT preparation FROM admin_template_uploads WHERE id=$1 AND state='complete'",
      [id],
    )
  ).rows[0];
  if (!row?.preparation)
    throw new BackendError("Prepare this template before reviewing it.", 409);
  const document = validatePrepared(row.preparation.document),
    model = createDocumentModel();
  const pages = [document, ...(document.pages || [])];
  return (
    '<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><title>Invitation preview</title><style>body{margin:0;padding:16px;background:#eee9e6}.studio-card{position:relative;container-type:inline-size;isolation:isolate;width:100%;max-width:600px;margin:0 auto 16px;overflow:hidden}.studio-object{position:absolute;transform-origin:center;box-sizing:border-box}.studio-object>span{display:block;width:100%;height:100%;white-space:pre-wrap;overflow-wrap:break-word}</style></head><body>' +
    pages.map((p) => model.markup(p)).join("") +
    "</body></html>"
  );
}
