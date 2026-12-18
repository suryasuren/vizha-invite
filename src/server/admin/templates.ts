import type { Pool, PoolClient } from "pg";
import { z } from "zod";
import { transaction } from "../database/pool";
import { assertDatabaseSchema } from "../database/schema";
import { BackendError } from "../environment";
import { verifyPSD } from "./source-verification";
import { cleanTemplateFiles } from "./template-cleanup";
import { adminRequestSchemas } from "./contracts.js";
import { digest, type TemplateStorage } from "./storage";
import { TEMPLATE_CHUNK_BYTES } from "../../features/admin/contracts";

type Upload = {
  id: string;
  created_by: string;
  name: string;
  category_id: string;
  unit_amount: number;
  filename: string;
  bytes: number;
  storage_scope: string;
  source_sha256: string | null;
  state: "uploading" | "complete" | "deleting";
  parts: Record<string, { sha256: string; bytes: number }>;
  product_id: string | null;
};
const dto = (row: Upload) => ({
  id: row.id,
  state: row.state,
  parts: Object.keys(row.parts)
    .map(Number)
    .sort((a, b) => a - b),
  productId: row.product_id,
});
export function priceInPaise(price: string) {
  if (!/^(?:0|[1-9]\d{0,6})(?:\.\d{1,2})?$/.test(price))
    throw new BackendError(
      "Enter a valid INR price with up to two decimal places.",
      400,
    );
  const [rupees, paise = ""] = price.split(".");
  const amount = Number(rupees) * 100 + Number(paise.padEnd(2, "0"));
  if (amount < 1 || amount > 100000000)
    throw new BackendError("Price must be between ₹0.01 and ₹10,00,000.", 400);
  return amount;
}
export function validatePSD(bytes: Buffer) {
  if (
    bytes.length < 30 ||
    bytes.toString("latin1", 0, 4) !== "8BPS" ||
    bytes.readUInt16BE(4) !== 1 ||
    bytes.subarray(6, 12).some(Boolean) ||
    bytes.readUInt16BE(12) < 1 ||
    bytes.readUInt16BE(12) > 56 ||
    bytes.readUInt32BE(14) < 1 ||
    bytes.readUInt32BE(14) > 30000 ||
    bytes.readUInt32BE(18) < 1 ||
    bytes.readUInt32BE(18) > 30000 ||
    ![1, 8, 16, 32].includes(bytes.readUInt16BE(22)) ||
    ![0, 1, 2, 3, 4, 7, 8, 9].includes(bytes.readUInt16BE(24))
  )
    throw new BackendError(
      "Choose a valid Photoshop PSD file. PSB files are not supported.",
      400,
    );
}
async function row(db: Pool | PoolClient, id: string, lock = false) {
  if (!z.uuid().safeParse(id).success)
    throw new BackendError("Template not found.", 404);
  const result = await db.query<Upload>(
    `SELECT * FROM admin_template_uploads WHERE id=$1${lock ? " FOR UPDATE" : ""}`,
    [id],
  );
  if (!result.rows[0]) throw new BackendError("Template not found.", 404);
  return result.rows[0];
}
function owner(upload: Upload, userId: string, storage: TemplateStorage) {
  if (upload.created_by !== userId)
    throw new BackendError("Upload not found.", 404);
  if (upload.storage_scope !== storage.scope)
    throw new BackendError(
      "This upload belongs to a different storage configuration.",
      409,
    );
}
export async function startTemplate(
  pool: Pool,
  userId: string,
  storage: TemplateStorage,
  body: unknown,
) {
  const parsed = adminRequestSchemas.adminTemplateStart.safeParse(body);
  if (!parsed.success)
    throw new BackendError(
      "Check the template name, price, category and PSD file (maximum 300 MiB).",
      400,
    );
  const input = parsed.data,
    amount = priceInPaise(input.price);
  return transaction(pool, async (db) => {
    await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
      `admin-upload:${userId}`,
    ]);
    const old = await db.query<Upload>(
      "SELECT * FROM admin_template_uploads WHERE id=$1",
      [input.id],
    );
    if (old.rows[0]) {
      const existing = old.rows[0];
      owner(existing, userId, storage);
      if (
        existing.name !== input.name ||
        existing.category_id !== input.categoryId ||
        existing.unit_amount !== amount ||
        existing.filename !== input.filename ||
        existing.bytes !== input.bytes ||
        existing.source_sha256 !== input.sha256 ||
        existing.state === "deleting"
      )
        throw new BackendError(
          "Upload details changed. Cancel and add the template again.",
          409,
        );
      return dto(existing);
    }
    await rejectDuplicate(db, input.sha256);
    if (
      (
        await db.query("SELECT 1 FROM admin_template_cleanup WHERE id=$1", [
          input.id,
        ])
      ).rowCount
    )
      throw new BackendError(
        "This upload was discarded. Start a new upload.",
        409,
      );
    const active = await db.query(
      "SELECT 1 FROM product_categories WHERE id=$1 AND status='active'",
      [input.categoryId],
    );
    if (!active.rowCount)
      throw new BackendError("Choose an active category.", 400);
    const pending = await db.query(
      "SELECT count(*)::int AS count FROM admin_template_uploads WHERE created_by=$1 AND state<>'complete'",
      [userId],
    );
    if (pending.rows[0].count >= 3)
      throw new BackendError(
        "Finish or discard your previous uploads before adding another.",
        409,
      );
    const result = await db.query<Upload>(
      "INSERT INTO admin_template_uploads(id,created_by,name,category_id,unit_amount,filename,bytes,storage_scope,source_sha256) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *",
      [
        input.id,
        userId,
        input.name,
        input.categoryId,
        amount,
        input.filename,
        input.bytes,
        storage.scope,
        input.sha256,
      ],
    );
    return dto(result.rows[0]);
  });
}
export async function putTemplatePart(
  pool: Pool,
  userId: string,
  storage: TemplateStorage,
  id: string,
  part: number,
  body: unknown,
) {
  const parsed = adminRequestSchemas.adminTemplateChunk.safeParse(body);
  if (!parsed.success) throw new BackendError("Invalid file part.", 400);
  const bytes = Buffer.from(parsed.data.base64, "base64");
  if (
    bytes.toString("base64") !== parsed.data.base64 ||
    digest(bytes) !== parsed.data.sha256
  )
    throw new BackendError(
      "The file part failed its integrity check. Please retry.",
      400,
    );
  return transaction(pool, async (db) => {
    const upload = await row(db, id, true);
    owner(upload, userId, storage);
    if (upload.state !== "uploading" || !upload.source_sha256)
      throw new BackendError(
        "This upload is no longer accepting file parts.",
        409,
      );
    const count = Math.ceil(upload.bytes / TEMPLATE_CHUNK_BYTES);
    if (
      !Number.isInteger(part) ||
      part < 0 ||
      part >= count ||
      bytes.length !==
        Math.min(
          TEMPLATE_CHUNK_BYTES,
          upload.bytes - part * TEMPLATE_CHUNK_BYTES,
        )
    )
      throw new BackendError("Invalid file part size or position.", 400);
    if (part === 0) validatePSD(bytes);
    const previous = upload.parts[String(part)];
    if (previous && previous.sha256 !== parsed.data.sha256)
      throw new BackendError(
        "This file differs from the original upload.",
        409,
      );
    // A slow link can exceed the default 15s idle-in-transaction guard.
    // Keep the per-upload lock through put + possible conflict read + readback.
    await db.query("SET LOCAL idle_in_transaction_session_timeout='190s'");
    await storage.put(id, part, bytes);
    if (digest(await storage.read(id, part)) !== parsed.data.sha256)
      throw Error("Stored template integrity mismatch");
    upload.parts[String(part)] = {
      sha256: parsed.data.sha256,
      bytes: bytes.length,
    };
    await db.query(
      "UPDATE admin_template_uploads SET parts=$2,last_activity=now() WHERE id=$1",
      [id, JSON.stringify(upload.parts)],
    );
    return dto(upload);
  });
}
async function rejectDuplicate(
  db: PoolClient,
  sha256: string,
  upload?: Upload,
) {
  const match = await db.query(
    `SELECT p.code FROM products p JOIN admin_template_uploads u ON u.product_id=p.id
    WHERE u.state='complete' AND (u.source_sha256=$1 OR u.preparation->>'sourceSha256'=$1 OR (u.bytes=$2 AND u.parts=$3::jsonb))
    UNION ALL SELECT p.code FROM products p JOIN product_template_revisions r ON r.product_id=p.id
    WHERE r.source_archive->>'sourceSha256'=$1 LIMIT 1`,
    [sha256, upload?.bytes ?? null, upload?.parts ?? null],
  );
  if (match.rowCount)
    throw new BackendError(
      "This PSD already exists as " +
        match.rows[0].code +
        ". Check the library before uploading another copy.",
      409,
    );
}

// Coalesce a repeated request on the same server. Across instances the
// locked recheck and unique index remain authoritative.
let checking: { id: string; hash: string; task: Promise<void> } | undefined;
export async function completeTemplate(
  pool: Pool,
  userId: string,
  storage: TemplateStorage,
  id: string,
) {
  const upload = await row(pool, id);
  owner(upload, userId, storage);
  if (upload.state === "complete") return dto(upload);
  const hash = upload.source_sha256;
  if (
    !hash ||
    upload.state !== "uploading" ||
    Object.keys(upload.parts).length !==
      Math.ceil(upload.bytes / TEMPLATE_CHUNK_BYTES)
  )
    throw new BackendError(
      "The PSD upload is incomplete. Retry the upload.",
      409,
    );
  if (checking && (checking.id !== id || checking.hash !== hash))
    throw new BackendError("Another PSD is being checked. Retry shortly.", 503);
  if (!checking) {
    const task = verifyPSD(storage, { ...upload, source_sha256: hash }).finally(
      () => {
        checking = undefined;
      },
    );
    checking = { id, hash, task };
  }
  await checking.task;
  return transaction(pool, async (db) => {
    const current = await row(db, id, true);
    owner(current, userId, storage);
    if (current.state === "complete") return dto(current);
    if (
      current.state !== "uploading" ||
      current.source_sha256 !== hash ||
      current.bytes !== upload.bytes ||
      JSON.stringify(current.parts) !== JSON.stringify(upload.parts)
    )
      throw new BackendError(
        "Upload changed during verification. Refresh and retry.",
        409,
      );
    await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
      "admin-source:" + hash,
    ]);
    await rejectDuplicate(db, hash, current);
    await db.query(
      "UPDATE admin_template_uploads SET verified_at=now() WHERE id=$1",
      [id],
    );
    await db.query("SELECT finalize_admin_template($1,$2)", [id, userId]);
    return dto(await row(db, id));
  });
}
const TEMPLATE_STATUSES = ["draft", "ready", "published", "archived"] as const;
// Saved templates with their review status, filtered by search and category.
// $1 search, $2 category id.
const SAVED_TEMPLATES = `SELECT u.id,p.code,u.name,c.name AS category,u.unit_amount AS "unitAmount",u.filename,u.bytes,u.created_at AS "createdAt",
  CASE WHEN p.status='active' THEN 'published' WHEN p.status='archived' THEN 'archived' WHEN u.preparation IS NOT NULL THEN 'ready' ELSE 'draft' END AS status,
  u.preparation->>'revision' AS revision,u.preparation_error AS "preparationError",c.slug AS "categorySlug",p.legacy_design_id AS "designId",
  coalesce(u.preparation->>'preview',p.preview_image) AS "previewImage"
  FROM admin_template_uploads u JOIN products p ON p.id=u.product_id JOIN product_categories c ON c.id=u.category_id
  WHERE u.state='complete' AND ($1='' OR position(lower($1) in lower(u.name || ' ' || p.code))>0) AND ($2='' OR u.category_id::text=$2)`;
export async function listTemplates(
  pool: Pool,
  params: URLSearchParams,
  userId: string,
) {
  if (
    [...params.keys()].some(
      (key) =>
        !["page", "q", "category", "status"].includes(key) ||
        params.getAll(key).length !== 1,
    )
  )
    throw new BackendError("Invalid template filters.", 400);
  const page = params.get("page") || "1",
    search = (params.get("q") || "").trim(),
    category = params.get("category") || "",
    status = params.get("status") || "";
  if (
    !/^[1-9]\d{0,4}$/.test(page) ||
    Number(page) > 10000 ||
    search.length > 100 ||
    (category && !z.uuid().safeParse(category).success) ||
    (status && !(TEMPLATE_STATUSES as readonly string[]).includes(status))
  )
    throw new BackendError("Invalid template filters.", 400);
  const [templates, totals, categories, pending] = await Promise.all([
    pool.query(
      `SELECT * FROM (${SAVED_TEMPLATES}) t WHERE ($3='' OR status=$3) ORDER BY "createdAt" DESC,id DESC LIMIT 21 OFFSET $4`,
      [search, category, status, (Number(page) - 1) * 20],
    ),
    pool.query<{ status: (typeof TEMPLATE_STATUSES)[number]; count: number }>(
      `SELECT status,count(*)::integer AS count FROM (${SAVED_TEMPLATES}) t GROUP BY status`,
      [search, category],
    ),
    pool.query(
      "SELECT id,name FROM product_categories WHERE status='active' ORDER BY sort_order,name",
    ),
    pool.query(
      `SELECT id,name,state,source_sha256 AS sha256,filename,unit_amount AS "unitAmount",category_id AS "categoryId" FROM admin_template_uploads WHERE created_by=$1 AND state<>'complete' ORDER BY created_at DESC LIMIT 3`,
      [userId],
    ),
  ]);
  const counts = Object.fromEntries(TEMPLATE_STATUSES.map((s) => [s, 0]));
  for (const row of totals.rows) counts[row.status] = row.count;
  return {
    pending: pending.rows,
    templates: templates.rows.slice(0, 20),
    counts,
    categories: categories.rows,
    page: Number(page),
    hasMore: templates.rows.length > 20,
  };
}
export async function readTemplatePart(
  pool: Pool,
  storage: TemplateStorage,
  id: string,
  part: number,
) {
  const upload = await row(pool, id);
  if (
    upload.state !== "complete" ||
    !Number.isInteger(part) ||
    part < 0 ||
    !upload.parts[String(part)]
  )
    throw new BackendError("Template file part not found.", 404);
  if (upload.storage_scope !== storage.scope)
    throw new BackendError(
      "Template storage configuration does not match this file.",
      409,
    );
  const bytes = await storage.read(id, part),
    expected = upload.parts[String(part)];
  if (bytes.length !== expected.bytes || digest(bytes) !== expected.sha256)
    throw Error("Template download integrity mismatch");
  return { base64: bytes.toString("base64"), sha256: expected.sha256 };
}
export async function discardTemplate(
  pool: Pool,
  userId: string,
  storage: TemplateStorage,
  id: string,
) {
  await transaction(pool, async (db) => {
    const upload = await row(db, id, true);
    owner(upload, userId, storage);
    if (upload.state === "complete")
      throw new BackendError("Saved templates cannot be discarded.", 409);
    await db.query(
      "DELETE FROM admin_template_uploads WHERE id=$1 AND state<>'complete'",
      [id],
    );
  });
  await cleanTemplateFiles(pool, storage, id);
  return { ok: true };
}

// The database refuses these with a message; show the admin what to do.
function lifecycleError(error: unknown): never {
  const message = error instanceof Error ? error.message : "";
  if (message === "Template not found")
    throw new BackendError("Template not found.", 404);
  if (message === "Published templates cannot be deleted")
    throw new BackendError(
      "A published template can't be deleted. Remove it from the catalogue instead.",
      409,
    );
  if (message === "Only published templates can be archived or restored")
    throw new BackendError(
      "Only a published template can be removed from or restored to the catalogue.",
      409,
    );
  throw error;
}

// Deletes a template that was never published: its catalogue draft, its
// translations and history links, then its PSD and previews.
export async function deleteTemplate(
  pool: Pool,
  storage: TemplateStorage,
  id: string,
  actorId: string,
) {
  const upload = await row(pool, id);
  if (upload.state !== "complete")
    throw new BackendError("Template not found.", 404);
  if (upload.storage_scope !== storage.scope)
    throw new BackendError(
      "This template belongs to a different storage configuration.",
      409,
    );
  await assertDatabaseSchema(pool);
  await pool
    .query("SELECT delete_admin_template($1,$2)", [id, actorId])
    .catch(lifecycleError);
  await cleanTemplateFiles(pool, storage, id);
  return { ok: true };
}

// Takes a published template out of the catalogue (listed=false) or puts it
// back. Customers who already have it keep it either way.
export async function listTemplate(
  pool: Pool,
  id: string,
  actorId: string,
  listed: boolean,
) {
  if (!z.uuid().safeParse(id).success)
    throw new BackendError("Template not found.", 404);
  await assertDatabaseSchema(pool);
  await pool
    .query("SELECT list_admin_template($1,$2,$3)", [id, actorId, listed])
    .catch(lifecycleError);
  return { ok: true };
}
