import type { Pool } from "pg";
import { z } from "zod";
import { VIDEO_PART } from "../../features/admin/video-contracts";
import { BackendError } from "../environment";
import { transaction } from "../database/pool";
import { apiError, readJSON, requireOrigin } from "../http";
import { contractJSON } from "../api/contracts.js";
import { limitOperation } from "../request-limits";
import { pageParameter } from "../query";
import { requireAdmin } from "./authorization";
import { adminRequestSchemas } from "./contracts.js";
import { priceInPaise } from "./templates";
import { digest, templateStorage, type TemplateStorage } from "./storage";

import {
  changePublication,
  type PublicationChange,
} from "./video-publications";
import { proofResponse, coverResponse } from "./video-media";
type Change = Exclude<
  z.infer<typeof adminRequestSchemas.adminVideoChange>,
  PublicationChange
>;
function conflict(message: string): never {
  throw new BackendError(message, 409);
}
function missing(): never {
  throw new BackendError("Video draft not found.", 404);
}
const partNumbers = (parts: Record<string, string>) =>
  Object.keys(parts)
    .map(Number)
    .sort((a, b) => a - b);

export async function changeVideo(
  pool: Pool,
  store: TemplateStorage,
  user: string,
  owner: boolean,
  input: Change,
) {
  const scope = store.scope;
  if (input.action === "start") {
    const amount = priceInPaise(input.price);
    return transaction(pool, async (db) => {
      await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
        "video:" + scope,
      ]);
      const existing = (
        await db.query(
          "SELECT * FROM admin_video_drafts WHERE storage_scope=$1 AND source_sha256=$2",
          [scope, input.sha256],
        )
      ).rows[0];
      if (existing) {
        if (existing.created_by !== user || existing.state === "deleting")
          conflict("This package already exists in the library.");
        if (
          existing.title !== input.title ||
          existing.unit_amount !== amount ||
          Number(existing.bytes) !== input.bytes
        )
          conflict("Use the original title and price to resume this package.");
        return { id: existing.id, parts: partNumbers(existing.parts) };
      }
      const count = await db.query(
        "SELECT count(*)::int AS count FROM admin_video_drafts WHERE created_by=$1 AND storage_scope=$2 AND state IN ('uploading','queued','working','failed')",
        [user, scope],
      );
      if (count.rows[0].count >= 3)
        conflict("Finish or discard a pending upload before adding another.");
      const result = await db.query(
        "INSERT INTO admin_video_drafts(created_by,storage_scope,title,unit_amount,bytes,source_sha256) VALUES($1,$2,$3,$4,$5,$6) RETURNING id",
        [user, scope, input.title, amount, input.bytes, input.sha256],
      );
      return { id: result.rows[0].id, parts: [] };
    });
  }
  const { id } = input;
  const draft = (
    await pool.query(
      "SELECT * FROM admin_video_drafts WHERE id=$1 AND storage_scope=$2",
      [id, scope],
    )
  ).rows[0];
  if (
    !draft ||
    (!owner && draft.created_by !== user && input.action !== "proof")
  )
    missing();
  const result = { id, parts: [] };
  if (input.action === "part") {
    const { index, sha256 } = input;
    const size = Math.min(VIDEO_PART, Number(draft.bytes) - index * VIDEO_PART);
    const bytes = Buffer.from(input.base64, "base64");
    // Round-trip instead of a megabyte-scale regular expression on the request thread.
    if (
      bytes.length !== size ||
      bytes.toString("base64") !== input.base64 ||
      digest(bytes) !== sha256 ||
      (!index && bytes.readUInt32BE(0) !== 0x504b0304)
    )
      throw new BackendError("Check your ZIP and retry the upload.", 400);
    if (draft.parts[index] === sha256) return result;
    if (draft.state !== "uploading" || draft.parts[index])
      conflict("This upload has changed.");
    // Network I/O is outside a transaction. Conditional writes make retries safe.
    await store.put(id, index, bytes);
    const saved = await pool.query(
      "UPDATE admin_video_drafts SET parts=parts || $2::jsonb,updated_at=now() WHERE id=$1 AND state='uploading'",
      [id, JSON.stringify({ [index]: sha256 })],
    );
    if (!saved.rowCount) conflict("The upload is closed.");
    return result;
  }
  if (input.action === "discard") {
    const discarded = await pool.query(
      "UPDATE admin_video_drafts SET state='deleting',available_at=now(),attempts=0,updated_at=now() WHERE id=$1 AND state IN ('uploading','failed') AND proof_id IS NULL",
      [id],
    );
    if (!discarded.rowCount) conflict("This draft can no longer be discarded.");
    return result;
  }
  if (input.action === "finish" && draft.state !== "uploading") return result;
  if (
    input.action === "finish" &&
    Object.keys(draft.parts).length !==
      Math.ceil(Number(draft.bytes) / VIDEO_PART)
  )
    conflict("Resume the missing upload parts first.");
  const expected =
    input.action === "finish"
      ? "uploading"
      : input.action === "retry"
        ? "failed"
        : "ready";
  if (
    input.action === "proof" &&
    new Set([
      ...input.values.map((v) => "v" + v.id),
      ...input.overrides.map((v) => "o" + v.id),
    ]).size !==
      input.values.length + input.overrides.length
  )
    throw new BackendError("Each field may be supplied only once.", 400);
  const request =
    input.action === "proof"
      ? JSON.stringify({
          values: Object.fromEntries(input.values.map((v) => [v.id, v.value])),
          overrides: Object.fromEntries(
            input.overrides.map((v) => [v.id, v.value]),
          ),
          actor: user,
        })
      : null;
  return transaction(pool, async (db) => {
    if (input.action === "proof") {
      await db.query(
        "SELECT id FROM admin_video_drafts WHERE id=$1 FOR UPDATE",
        [id],
      );
      const review = await db.query(
        "SELECT published_at FROM admin_video_publications WHERE draft_id=$1 AND withdrawn_at IS NULL",
        [id],
      );
      if (review.rows[0]?.published_at)
        conflict("Unpublish this video before rendering changes.");
      if (review.rowCount)
        await db.query(
          "UPDATE admin_video_publications SET withdrawn_at=now(),withdrawn_by=$2 WHERE draft_id=$1 AND withdrawn_at IS NULL",
          [id, user],
        );
    }
    const saved = await db.query(
      "UPDATE admin_video_drafts SET state='queued',attempts=0,available_at=now(),error=NULL,requested=$3,updated_at=now() WHERE id=$1 AND state=$2",
      [id, expected, request],
    );
    if (!saved.rowCount) conflict("This draft changed. Refresh and try again.");
    return result;
  });
}

export async function videoRoute(request: Request, id?: string, proof = false) {
  let store: TemplateStorage | undefined;
  try {
    const writing = request.method === "POST";
    const { pool, config, user, access } = await requireAdmin(
      request.headers,
      "read",
    );
    if (writing) requireOrigin(request, config);
    await limitOperation(
      pool,
      config,
      writing ? "admin:write" : "admin:read",
      user.id,
    );
    store = templateStorage(config, "video");
    if (writing) {
      const parsed = adminRequestSchemas.adminVideoChange.safeParse(
        await readJSON(request, 4195328),
      );
      if (!parsed.success)
        throw new BackendError(
          "Check the video details and required fields.",
          400,
        );
      const input = parsed.data;
      if (input.action === "review" || "publication" in input) {
        if (input.action === "review" || input.action === "clip")
          await limitOperation(pool, config, "admin:prepare", user.id);
        return contractJSON(
          "adminVideoChange",
          await changePublication(pool, store, user.id, access, input),
        );
      }
      if (!(input.action === "proof" ? access.review : access.upload))
        throw new BackendError(
          "This action requires additional template access.",
          403,
        );
      if (["finish", "retry", "proof"].includes(input.action))
        await limitOperation(pool, config, "admin:prepare", user.id);
      return contractJSON(
        "adminVideoChange",
        await changeVideo(pool, store, user.id, access.owner, input),
      );
    }
    if (id) {
      if (!z.uuid().safeParse(id).success) missing();
      const draft = (
        await pool.query(
          "SELECT created_by,metadata,proof_id,proof_bytes,proof_sha256 FROM admin_video_drafts WHERE id=$1 AND storage_scope=$2",
          [id, store.scope],
        )
      ).rows[0];
      if (
        !draft?.proof_id ||
        !(
          access.review ||
          access.publish ||
          (access.upload && draft.created_by === user.id)
        )
      )
        missing();
      if (!proof) return contractJSON("adminVideoDetail", draft.metadata.form);
      // The client selects a rendition, never an object key or source part.
      const params = new URL(request.url).searchParams;
      if (params.has("v") && params.get("v") !== draft.proof_id) missing();
      const variant = params.get("asset");
      if (variant === "cover" && (access.review || access.publish)) {
        const cover = await pool.query(
          "SELECT cover_sha256 FROM admin_video_publications WHERE draft_id=$1 AND proof_id=$2 AND withdrawn_at IS NULL AND id::text=$3",
          [id, draft.proof_id, params.get("review")],
        );
        if (!cover.rowCount) missing();
        return await coverResponse(
          store,
          draft.proof_id,
          cover.rows[0].cover_sha256,
        );
      }
      const live = draft.metadata.live;
      if (variant === "layout") {
        const headers = {
          "Cache-Control": "private, no-store",
          "Content-Type": "application/json",
          "Cross-Origin-Resource-Policy": "same-origin",
          "X-Content-Type-Options": "nosniff",
        };
        if (!live) return new Response(null, { status: 204, headers });
        const data = await store.readDerived(live.id, live.layout);
        if (digest(data) !== live.layout) throw Error("Invalid live layout");
        return new Response(new Uint8Array(data), { headers });
      }
      const reviewSample =
        variant === "sample" && (access.review || access.publish);
      if (variant !== null && !reviewSample && (variant !== "live" || !live))
        missing();
      const response = await proofResponse(
        request,
        store,
        variant === "live"
          ? {
              proof_id: live.id,
              proof_bytes: live.size,
              proof_sha256: live.hashes,
            }
          : draft,
        reviewSample ? draft.metadata.sample : undefined,
      );
      if (response.body) store = undefined;
      return response;
    }
    const page = pageParameter(new URL(request.url).searchParams);
    const rows = await pool.query(
      `SELECT d.id,title,unit_amount AS price,state,created_by=$2 AS own,error,revision,
  p.id AS publication,p.category_id AS category,p.published_at IS NOT NULL AS published,
  (SELECT code FROM products WHERE video_publication_id=p.id) AS code,
  (metadata->'clip'->>'start')::int AS "clipStart",
  (metadata->'clip'->>'duration')::int AS "clipDuration",
  coalesce(requested->>'kind'='clip',false) AS "clipPending",
  coalesce(jsonb_array_length(metadata->'form'->'layers'),0) AS placements,
  CASE WHEN $3 OR (created_by=$2 AND $4) THEN d.proof_id END AS proof,
  coalesce(jsonb_array_length(metadata->'form'->'fields'),0) AS count,updated_at AS updated
  FROM admin_video_drafts d LEFT JOIN admin_video_publications p ON p.draft_id=d.id AND p.proof_id=d.proof_id AND p.withdrawn_at IS NULL
  WHERE d.storage_scope=$1 AND (state='ready' OR created_by=$2 OR $5 OR ($3 AND d.proof_id IS NOT NULL))
  ORDER BY updated_at DESC,d.id DESC LIMIT 21 OFFSET $6`,
      [
        store.scope,
        user.id,
        access.review || access.publish,
        access.upload,
        access.owner,
        (page - 1) * 20,
      ],
    );
    const categories = await pool.query(
      "SELECT id,name FROM product_categories WHERE status='active' ORDER BY sort_order,name",
    );
    return contractJSON("adminVideos", {
      drafts: rows.rows.slice(0, 20),
      hasMore: rows.rows.length > 20,
      categories: categories.rows,
    });
  } catch (error) {
    return apiError(error);
  } finally {
    store?.close();
  }
}
