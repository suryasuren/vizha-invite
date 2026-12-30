import type { Pool } from "pg";
import { z } from "zod";
import { coverResponse, proofResponse } from "../admin/video-media";
import { digest, type TemplateStorage } from "../admin/storage";
import type { VideoMeta } from "../../features/admin/video-contracts";
import type { EditorField } from "../../features/video/video-preview";

const live = `FROM admin_video_publications p
  JOIN admin_video_drafts d ON d.id=p.draft_id AND d.storage_scope=p.storage_scope
    AND d.template_key=p.template_key AND d.proof_id=p.proof_id
  JOIN product_categories c ON c.id=p.category_id AND c.status='active'`;
const liveWhere = `WHERE p.storage_scope=$1 AND p.published_at IS NOT NULL AND p.withdrawn_at IS NULL
    AND d.state='ready' AND d.metadata->>'locale'='en-IN'
    AND (d.metadata->'clip'->>'duration')::int BETWEEN 5 AND 10`;

// The badge describes the complete invitation. Playback only serves the clip.
const filmSeconds = `(d.metadata->'form'->>'frames')::int / (d.metadata->'form'->>'fps')::int`;

export type VideoListing = {
  id: string;
  title: string;
  price: number;
  category: string;
  seconds: number;
  cartDesign: number;
};
export type FeaturedVideo = Pick<
  VideoListing,
  "id" | "title" | "seconds" | "cartDesign"
> & {
  occasion: "wedding" | "engagement" | "celebrations";
  total: number;
};

// Keep each occasion reachable even when the newest ten films are all weddings.
// Counts cover all matching publications, while each tab displays up to ten.
export async function featuredVideos(pool: Pool, scope: string) {
  const result = await pool.query<FeaturedVideo>(
    `
    WITH films AS (
      SELECT p.id,d.title,p.published_at,product.legacy_design_id AS "cartDesign",
        CASE WHEN c.slug IN ('wedding','reception') THEN 'wedding'
             WHEN c.slug='engagement' THEN 'engagement'
             ELSE 'celebrations' END AS occasion,
        ${filmSeconds} AS seconds
      ${live}
      JOIN products product ON product.video_publication_id=p.id AND product.status='active'
      JOIN product_variants v ON v.product_id=product.id AND v.is_default AND v.status='active'
      ${liveWhere}
    ), ranked AS (
      SELECT *,count(*) OVER (PARTITION BY occasion)::int AS total,
        row_number() OVER (PARTITION BY occasion ORDER BY published_at DESC,id DESC) AS rank
      FROM films
    )
    SELECT id,title,seconds,"cartDesign",occasion,total FROM ranked WHERE rank<=10 ORDER BY published_at DESC,id DESC
  `,
    [scope],
  );
  return result.rows;
}

export async function publicVideos(pool: Pool, scope: string, page: number) {
  const size = 24;
  const result = await pool.query<VideoListing>(
    `SELECT p.id,d.title,v.unit_amount AS price,c.name AS category,
      product.legacy_design_id AS "cartDesign",
 ${filmSeconds} AS seconds
 ${live}
 JOIN products product ON product.video_publication_id=p.id AND product.status='active'
 JOIN product_variants v ON v.product_id=product.id AND v.is_default AND v.status='active'
 ${liveWhere} ORDER BY p.published_at DESC,p.id DESC LIMIT $2 OFFSET $3`,
    [scope, size + 1, (page - 1) * size],
  );
  return { items: result.rows.slice(0, size), more: result.rows.length > size };
}

// Only send the worker's web lettering tracks, fonts and approved public wording.
// A placement changed independently by a reviewer must not reveal its old value.
function editorLayout(bytes: Buffer, form: VideoMeta, price: number) {
  const { layers, fonts, sources, titles, surface } = JSON.parse(
    bytes.toString("utf8"),
  );
  const used = new Set<string>();
  const extra: EditorField[] = [];
  const replacements = new Map(form.layers.map((l) => [l.id, l.replacement]));
  for (const layer of layers) {
    const replacement = replacements.get(layer.id);
    if (replacement == null) {
      used.add(layer.field);
      if (layer.timeField) used.add(layer.timeField);
      continue;
    }
    const original = form.fields.find((f) => f.id === layer.field)!;
    const id = "placement:" + layer.id;
    extra.push({
      id,
      group: original.group,
      label: original.label + " · " + Math.floor(layer.start / form.fps) + "s",
      value: replacement,
      type: "text",
      required: false,
    });
    Object.assign(layer, {
      field: id,
      format: "plain",
      prefix: undefined,
      suffix: undefined,
      timeField: undefined,
    });
  }
  const fields = form.fields
    .filter((f) => used.has(f.id))
    .map(({ id, group, label, value, type, required }) => ({
      id,
      group,
      label,
      value,
      type,
      required,
    }));
  return Response.json(
    {
      form: {
        fields: fields.concat(extra),
        fps: form.fps,
        frames: form.frames,
        price,
      },
      layers,
      fonts,
      sources,
      titles,
      surface,
    },
    {
      headers: {
        "Cache-Control": "private, no-store",
        "Cross-Origin-Resource-Policy": "same-origin",
        "X-Content-Type-Options": "nosniff",
      },
    },
  );
}

// Authorize every range by publication, never by private draft or object key.
export async function publicVideoSample(
  pool: Pool,
  store: TemplateStorage,
  id: string,
  request: Request,
) {
  let streaming = false;
  try {
    const params = new URL(request.url).searchParams;
    const missing = () =>
      new Response(null, {
        status: 404,
        headers: { "Cache-Control": "no-store" },
      });
    if (!z.uuid().safeParse(id).success || params.size > 1) return missing();
    const editor = params.get("editor");
    if (editor === "layout" || editor === "film") {
      const row = (
        await pool.query(
          `SELECT d.metadata->'live' AS proxy, d.unit_amount,
          CASE WHEN $3 THEN d.metadata->'form' END AS form
          ${live} ${liveWhere} AND p.id=$2 AND p.rights_confirmed`,
          [store.scope, id, editor === "layout"],
        )
      ).rows[0];
      const proxy = row?.proxy;
      if (!proxy?.layout || !proxy.id || !proxy.hashes?.length || !proxy.size)
        return missing();
      if (editor === "layout") {
        const bytes = await store.readDerived(proxy.id, proxy.layout);
        if (digest(bytes) !== proxy.layout)
          throw Error("Invalid preview layout");
        return editorLayout(bytes, row.form, row.unit_amount);
      }
      const response = await proofResponse(request, store, {
        proof_id: proxy.id,
        proof_bytes: proxy.size,
        proof_sha256: proxy.hashes,
      });
      streaming = !!response.body;
      return response;
    }
    if (params.size && params.get("cover") !== "1") return missing();
    const sample = (
      await pool.query(
        `SELECT d.proof_id,d.metadata->'clip' AS clip,
          CASE WHEN d.metadata->'sample'->>'publication'=p.id::text
            THEN d.metadata->'sample'->>'cover' ELSE p.cover_sha256 END AS cover_sha256
          ${live} ${liveWhere} AND p.id=$2`,
        [store.scope, id],
      )
    ).rows[0];
    if (!sample?.clip?.hashes?.length || !sample.clip.size) return missing();
    if (params.has("cover"))
      return await coverResponse(store, sample.proof_id, sample.cover_sha256);
    const response = await proofResponse(request, store, sample, sample.clip);
    streaming = !!response.body;
    return response;
  } finally {
    if (!streaming) store.close();
  }
}
