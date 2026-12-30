import type { PoolClient } from "pg";

export async function syncVideoProduct(
  client: PoolClient,
  publicationId: string,
  active: boolean,
) {
  if (!active) {
    await client.query(
      `UPDATE products SET status='archived',updated_at=now()
       WHERE video_publication_id=$1`,
      [publicationId],
    );
    await client.query(
      `UPDATE product_variants v SET status='archived',updated_at=now()
       FROM products p WHERE v.product_id=p.id AND p.video_publication_id=$1`,
      [publicationId],
    );
    await client.query(
      `UPDATE product_types SET status=CASE WHEN EXISTS(
         SELECT 1 FROM products p WHERE p.type_id=product_types.id AND p.status='active'
       ) THEN 'available' ELSE 'coming_soon' END WHERE code='video-invitation'`,
    );
    return;
  }

  const { rows } = await client.query(
    `SELECT p.id,p.template_key,d.title,d.unit_amount,c.name AS category
     FROM admin_video_publications p
     JOIN admin_video_drafts d ON d.id=p.draft_id AND d.storage_scope=p.storage_scope
     JOIN product_categories c ON c.id=p.category_id AND c.status='active'
     WHERE p.id=$1 AND p.published_at IS NOT NULL AND p.withdrawn_at IS NULL
       AND d.state='ready' AND d.metadata->>'locale'='en-IN'`,
    [publicationId],
  );
  const video = rows[0];
  if (!video) throw new Error("The published video is no longer available.");
  const code = `VZH-V-${publicationId.replaceAll("-", "").slice(0, 16).toUpperCase()}`;
  const slug = `video-${publicationId.replaceAll("-", "").slice(0, 24)}`;
  const product = (
    await client.query(
      `INSERT INTO products(legacy_design_id,type_id,code,slug,name,description,status,template_key,preview_image,metadata,published_at,video_publication_id)
       SELECT nextval('video_product_design_id')::integer,t.id,$2,$3,$4,$5,'active',$6,$7,$8::jsonb,now(),$1
       FROM product_types t WHERE t.code='video-invitation'
       ON CONFLICT(video_publication_id) WHERE video_publication_id IS NOT NULL DO UPDATE SET
         name=excluded.name,description=excluded.description,status='active',template_key=excluded.template_key,
         preview_image=excluded.preview_image,metadata=excluded.metadata,published_at=now(),updated_at=now()
       RETURNING id,code`,
      [
        publicationId,
        code,
        slug,
        video.title,
        `Personalised 1080p video invitation · ${video.category}`,
        video.template_key,
        `/video-invitations/${publicationId}/preview/?cover=1`,
        JSON.stringify({
          videoId: publicationId,
          languages: ["en"],
          pageCount: 1,
          collection: "video",
        }),
      ],
    )
  ).rows[0];
  if (!product) throw new Error("The video product type is unavailable.");
  await client.query(
    `INSERT INTO product_variants(product_id,sku,name,is_default,unit_amount,status)
     VALUES($1,$2,'Personalised 1080p video',true,$3,'active')
     ON CONFLICT(sku) DO UPDATE SET unit_amount=excluded.unit_amount,status='active',updated_at=now()`,
    [product.id, `${product.code}-MP4`, video.unit_amount],
  );
  await client.query(
    "UPDATE product_types SET status='available' WHERE code='video-invitation'",
  );
}
