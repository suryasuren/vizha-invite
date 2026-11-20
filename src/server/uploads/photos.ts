import { randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { BackendError } from "../environment";
import { transaction } from "../database/pool";
import { photoStorage, sha256, isPhotoId } from "./storage";
import { requestSchemas } from "../api/contracts.js";

export const photoChunkBytes = 512 * 1024;
type Photo = {
  id: string;
  user_id: string;
  sha256: string;
  bytes: number;
  mime_type: string;
  name: string;
  collection: string;
  state: "pending" | "complete" | "deleting";
  parts: Record<string, string>;
  expires_at: Date;
};
type Storage = ReturnType<typeof photoStorage>;
const invalid = () =>
  new BackendError(
    "Choose a valid PNG, JPG or WebP up to 5 MB.",
    400,
    "INVALID_REQUEST",
  );
const missing = () =>
  new BackendError("This private photo is unavailable.", 404, "NOT_FOUND");
const key = (id: string, part: number) => `photos/${id}/parts/${part}`;
const count = (photo: Photo) => Math.ceil(photo.bytes / photoChunkBytes);
const size = (photo: Photo, part: number) =>
  Math.min(photoChunkBytes, photo.bytes - part * photoChunkBytes);
const dto = (photo: Photo) => ({
  id: photo.id,
  sha256: photo.sha256,
  bytes: photo.bytes,
  mimeType: photo.mime_type,
  name: photo.name,
  collection: photo.collection,
  state: photo.state,
  chunkBytes: photoChunkBytes,
  parts: Object.keys(photo.parts)
    .map(Number)
    .sort((a, b) => a - b),
  expiresAt: photo.expires_at.toISOString(),
});
async function owned(
  db: Pool | PoolClient,
  owner: string,
  id: string,
  lock = false,
): Promise<Photo> {
  if (!isPhotoId(id)) throw missing();
  const { rows } = await db.query<Photo>(
    `SELECT * FROM customer_photo_uploads WHERE id=$1 AND user_id=$2 AND state<>'deleting'${lock ? " FOR UPDATE" : ""}`,
    [id, owner],
  );
  if (!rows[0]) throw missing();
  return rows[0];
}
function pending(photo: Photo) {
  if (photo.state !== "complete" && photo.expires_at.getTime() <= Date.now())
    throw new BackendError(
      "This unfinished upload expired. Remove it and select the photo again.",
      409,
      "CONFLICT",
    );
}
function validPart(photo: Photo, part: number) {
  if (!Number.isSafeInteger(part) || part < 0 || part >= count(photo))
    throw invalid();
}
export async function listPhotos(pool: Pool, owner: string) {
  const { rows } = await pool.query<Photo>(
    "SELECT * FROM customer_photo_uploads WHERE user_id=$1 AND state<>'deleting' ORDER BY created_at DESC,id LIMIT 12",
    [owner],
  );
  return { userId: owner, uploads: rows.map(dto) };
}
export async function startPhoto(pool: Pool, owner: string, input: unknown) {
  const parsed = requestSchemas.photoStart.safeParse(input);
  if (!parsed.success) throw invalid();
  const value = parsed.data;
  return transaction(pool, async (client) => {
    await client.query("SELECT id FROM users WHERE id=$1 FOR UPDATE", [owner]);
    const { rows } = await client.query<Photo>(
      "SELECT * FROM customer_photo_uploads WHERE user_id=$1 AND state<>'deleting' ORDER BY created_at,id",
      [owner],
    );
    const existing = rows.find((row) => row.sha256 === value.sha256);
    if (existing) {
      pending(existing);
      if (
        existing.bytes !== value.bytes ||
        existing.mime_type !== value.mimeType
      )
        throw invalid();
      return { upload: dto(existing) };
    }
    if (rows.length >= 12)
      throw new BackendError(
        "Your account has 12 photos. Remove a saved photo before adding another.",
        409,
        "CONFLICT",
      );
    const created = await client.query<Photo>(
      "INSERT INTO customer_photo_uploads(id,user_id,sha256,bytes,mime_type,name) VALUES($1,$2,$3,$4,$5,$6) RETURNING *",
      [
        randomUUID(),
        owner,
        value.sha256,
        value.bytes,
        value.mimeType,
        value.name,
      ],
    );
    return { upload: dto(created.rows[0]) };
  });
}
export async function photoStatus(pool: Pool, owner: string, id: string) {
  return { upload: dto(await owned(pool, owner, id)) };
}
export async function labelPhoto(
  pool: Pool,
  owner: string,
  id: string,
  input: unknown,
) {
  const parsed = requestSchemas.photoLabels.safeParse(input);
  if (!parsed.success) throw invalid();
  await owned(pool, owner, id);
  const { rows } = await pool.query<Photo>(
    "UPDATE customer_photo_uploads SET name=$3,collection=$4 WHERE id=$1 AND user_id=$2 AND state<>'deleting' RETURNING *",
    [id, owner, parsed.data.name, parsed.data.collection],
  );
  if (!rows[0]) throw missing();
  return { upload: dto(rows[0]) };
}
export async function putPhotoChunk(
  pool: Pool,
  storage: Storage,
  owner: string,
  id: string,
  part: number,
  input: unknown,
) {
  const parsed = requestSchemas.photoChunk.safeParse(input);
  if (!parsed.success) throw invalid();
  const bytes = Buffer.from(parsed.data.base64, "base64");
  if (
    bytes.toString("base64") !== parsed.data.base64 ||
    sha256(bytes) !== parsed.data.sha256
  )
    throw invalid();
  return transaction(pool, async (client) => {
    const photo = await owned(client, owner, id, true);
    pending(photo);
    validPart(photo, part);
    if (bytes.length !== size(photo, part)) throw invalid();
    if (photo.parts[part]) {
      if (photo.parts[part] !== parsed.data.sha256)
        throw new BackendError(
          "Upload chunk does not match the saved photo.",
          409,
          "CONFLICT",
        );
      return { upload: dto(photo) };
    }
    if (photo.state === "complete")
      throw new BackendError("This photo is already saved.", 409, "CONFLICT");
    await storage.put(key(id, part), bytes);
    photo.parts[part] = parsed.data.sha256;
    await client.query(
      "UPDATE customer_photo_uploads SET parts=$3::jsonb WHERE id=$1 AND user_id=$2",
      [id, owner, JSON.stringify(photo.parts)],
    );
    return { upload: dto(photo) };
  });
}
export function matchesImageType(bytes: Buffer, mime: string) {
  if (mime === "image/png")
    return bytes
      .subarray(0, 8)
      .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (mime === "image/jpeg")
    return bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  return (
    mime === "image/webp" &&
    bytes.subarray(0, 4).toString() === "RIFF" &&
    bytes.subarray(8, 12).toString() === "WEBP"
  );
}
export async function completePhoto(
  pool: Pool,
  storage: Storage,
  owner: string,
  id: string,
) {
  const photo = await owned(pool, owner, id);
  pending(photo);
  if (photo.state === "complete") return { upload: dto(photo) };
  if (Object.keys(photo.parts).length !== count(photo))
    throw new BackendError(
      "Some photo chunks are missing. Resume the upload.",
      409,
      "CONFLICT",
    );
  const chunks: Buffer[] = [];
  for (let part = 0; part < count(photo); part++) {
    const bytes = await storage.read(key(id, part), size(photo, part));
    if (
      bytes.length !== size(photo, part) ||
      sha256(bytes) !== photo.parts[part]
    )
      throw Error("Stored photo chunk failed integrity verification");
    chunks.push(bytes);
  }
  const bytes = Buffer.concat(chunks);
  if (
    sha256(bytes) !== photo.sha256 ||
    !matchesImageType(bytes, photo.mime_type)
  )
    throw invalid();
  const updated = await pool.query<Photo>(
    "UPDATE customer_photo_uploads SET state='complete',completed_at=now() WHERE id=$1 AND user_id=$2 AND state='pending' AND expires_at>now() AND parts=$3::jsonb RETURNING *",
    [id, owner, JSON.stringify(photo.parts)],
  );
  if (!updated.rows[0]) {
    const current = await owned(pool, owner, id);
    if (current.state !== "complete")
      throw new BackendError(
        "Photo upload changed. Refresh and resume.",
        409,
        "CONFLICT",
      );
    return { upload: dto(current) };
  }
  return { upload: dto(updated.rows[0]) };
}
export async function readPhotoChunk(
  pool: Pool,
  storage: Storage,
  owner: string,
  id: string,
  part: number,
) {
  const photo = await owned(pool, owner, id);
  if (photo.state !== "complete") throw missing();
  validPart(photo, part);
  const bytes = await storage.read(key(id, part), size(photo, part));
  if (bytes.length !== size(photo, part) || sha256(bytes) !== photo.parts[part])
    throw Error("Photo checksum mismatch");
  return { base64: bytes.toString("base64"), sha256: photo.parts[part] };
}
export async function removePhoto(
  pool: Pool,
  storage: Storage,
  owner: string,
  id: string,
  expiredOnly = false,
) {
  if (!isPhotoId(id)) throw missing();
  const marked = await pool.query(
    "UPDATE customer_photo_uploads SET state='deleting',completed_at=null,expires_at=now() WHERE id=$1 AND user_id=$2 AND (NOT $3 OR (state<>'complete' AND expires_at<now())) RETURNING id",
    [id, owner, expiredOnly],
  );
  if (!marked.rowCount) return { ok: true };
  await storage.remove(id);
  await pool.query(
    "DELETE FROM customer_photo_uploads WHERE id=$1 AND user_id=$2 AND state='deleting'",
    [id, owner],
  );
  return { ok: true };
}
export async function cleanupPhotos(pool: Pool, storage: Storage) {
  const { rows } = await pool.query<{ id: string; user_id: string }>(
    "SELECT id,user_id FROM customer_photo_uploads WHERE state<>'complete' AND expires_at<now() ORDER BY expires_at,id LIMIT 20",
  );
  for (const row of rows)
    await removePhoto(pool, storage, row.user_id, row.id, true);
  return rows.length;
}
