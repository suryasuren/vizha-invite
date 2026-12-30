import type { Pool } from "pg";
import sharp from "sharp";
import type { z } from "zod";
import type { AdminAccess } from "../../features/admin/access";
import { transaction } from "../database/pool";
import { BackendError } from "../environment";
import { syncVideoProduct } from "../commerce/video-products";
import type { adminRequestSchemas } from "./contracts.js";
import { digest, type TemplateStorage } from "./storage";

export type PublicationChange = Extract<
  z.infer<typeof adminRequestSchemas.adminVideoChange>,
  { action: "review" | "publish" | "unpublish" | "clip" }
>;

async function saveCover(
  store: TemplateStorage,
  proof: string,
  encoded: string,
) {
  const bytes = Buffer.from(encoded, "base64");
  const invalid = new BackendError("Choose another cover frame.", 400);
  if (
    bytes.toString("base64") !== encoded ||
    bytes[0] !== 255 ||
    bytes[1] !== 216
  )
    throw invalid;
  const image = sharp(bytes, {
    limitInputPixels: 360 * 640,
    failOn: "warning",
  });
  const info = await image.metadata().catch(() => null);
  if (info?.format !== "jpeg" || info.width !== 360 || info.height !== 640)
    throw invalid;
  const cover = await image
    .webp({ quality: 84 })
    .toBuffer()
    .catch(() => null);
  if (!cover) throw invalid;
  const hash = digest(cover);
  await store.putDerived(proof, hash, cover);
  return hash;
}

export async function changePublication(
  pool: Pool,
  store: TemplateStorage,
  user: string,
  access: AdminAccess,
  input: PublicationChange,
) {
  const { id, action } = input;
  const publish =
    action === "publish" || (action === "review" && input.publish);
  if (
    (action === "clip" &&
      !(input.publication ? access.publish : access.review)) ||
    (action === "review" && (!access.review || !input.rights)) ||
    (publish && !access.publish) ||
    (action === "unpublish" && !access.owner)
  )
    throw new BackendError("You do not have permission for this action.", 403);
  const stale = new BackendError(
    "The saved preview or review changed. Refresh and try again.",
    409,
  );
  let hash: string | undefined;
  if (action === "review") {
    // Avoid holding a database lock across object storage writes. Recheck under lock below.
    const check = await pool.query(
      "SELECT 1 FROM admin_video_drafts d WHERE id=$1 AND storage_scope=$2 AND state='ready' AND proof_id=$3 AND NOT EXISTS (SELECT 1 FROM admin_video_publications WHERE draft_id=d.id AND withdrawn_at IS NULL)",
      [id, store.scope, input.proof],
    );
    if (!check.rowCount) throw stale;
    hash = await saveCover(store, input.proof, input.cover);
  }
  return transaction(pool, async (db) => {
    const draft = (
      await db.query(
        `SELECT template_key,proof_id,metadata->>'locale' AS locale,
          metadata ? 'sample' AS sample, metadata ? 'clip' AS clip,requested,
          (metadata->'form'->>'frames')::int / (metadata->'form'->>'fps')::int AS seconds
          FROM admin_video_drafts WHERE id=$1 AND storage_scope=$2 AND state='ready' FOR UPDATE`,
        [id, store.scope],
      )
    ).rows[0];
    if (!draft?.proof_id || !draft.template_key) throw stale;
    const current = (
      await db.query(
        "SELECT id,category_id,published_at FROM admin_video_publications WHERE draft_id=$1 AND proof_id=$2 AND withdrawn_at IS NULL",
        [id, draft.proof_id],
      )
    ).rows[0];
    if (action === "clip") {
      if (
        draft.proof_id !== input.proof ||
        (current?.id ?? null) !== input.publication ||
        (current && !current.published_at) ||
        draft.requested
      )
        throw stale;
      if (!draft.sample)
        throw new BackendError(
          "Render a new preview before choosing a clip.",
          409,
        );
      if (!draft.seconds || input.start + input.duration > draft.seconds)
        throw new BackendError(
          "Choose a clip that ends within the video.",
          400,
        );
      await db.query(
        `UPDATE admin_video_drafts SET requested=$2,attempts=0,
        available_at=now(),updated_at=now(),error=NULL WHERE id=$1`,
        [
          id,
          {
            kind: "clip",
            start: input.start,
            duration: input.duration,
            actor: user,
          },
        ],
      );
      return { id, parts: [] };
    }
    if (action !== "unpublish" && (!draft.clip || draft.requested))
      throw new BackendError("Prepare the card clip before publishing.", 409);
    if (
      action === "review"
        ? current || input.proof !== draft.proof_id
        : current?.id !== input.publication
    )
      throw stale;
    if (action === "unpublish") {
      if (!current.published_at) throw stale;
      await db.query(
        "UPDATE admin_video_drafts SET requested=NULL WHERE id=$1 AND requested->>'kind'='clip'",
        [id],
      );
      await db.query(
        "UPDATE admin_video_publications SET withdrawn_at=now(),withdrawn_by=$2 WHERE id=$1",
        [current.id, user],
      );
      await syncVideoProduct(db, current.id, false);
    } else {
      if (current?.published_at || draft.locale !== "en-IN") throw stale;
      const category =
        action === "review" ? input.category : current.category_id;
      const active = await db.query(
        "SELECT 1 FROM product_categories WHERE id=$1 AND status='active'",
        [category],
      );
      if (!active.rowCount)
        throw new BackendError("Choose an active category.", 400);
      let publication = current?.id;
      if (action === "review") {
        const created = await db.query(
          "INSERT INTO admin_video_publications(draft_id,storage_scope,template_key,proof_id,cover_sha256,category_id,reviewed_by,rights_confirmed) VALUES ($1,$2,$3,$4,$5,$6,$7,true) RETURNING id",
          [
            id,
            store.scope,
            draft.template_key,
            draft.proof_id,
            hash,
            category,
            user,
          ],
        );
        publication = created.rows[0].id;
      }
      if (publish) {
        try {
          await db.query(
            "UPDATE admin_video_publications SET published_at=now(),published_by=$2 WHERE id=$1",
            [publication, user],
          );
        } catch (error) {
          if (
            (error as { constraint?: string }).constraint ===
            "video_live_revision"
          )
            throw new BackendError(
              "Unpublish the other revision of this template first.",
              409,
            );
          throw error;
        }
        await syncVideoProduct(db, publication!, true);
      }
    }
    await db.query(
      "UPDATE admin_video_drafts SET updated_at=now() WHERE id=$1",
      [id],
    );
    return { id, parts: [] };
  });
}
