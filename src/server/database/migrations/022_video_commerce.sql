-- Published video invitations become normal, immutable checkout products.
-- Keep their numeric cart identity disjoint from legacy e-invitation IDs.
CREATE SEQUENCE video_product_design_id START WITH 1000000;
SELECT setval('video_product_design_id', greatest(999999, coalesce((SELECT max(legacy_design_id) FROM products),0)), true);
ALTER TABLE products ADD COLUMN video_publication_id uuid REFERENCES admin_video_publications(id) ON DELETE RESTRICT;
CREATE UNIQUE INDEX products_video_publication ON products(video_publication_id) WHERE video_publication_id IS NOT NULL;

WITH live AS (
 SELECT p.id AS publication_id,p.template_key,d.title,d.unit_amount,c.name AS category
 FROM admin_video_publications p
 JOIN admin_video_drafts d ON d.id=p.draft_id AND d.storage_scope=p.storage_scope
 JOIN product_categories c ON c.id=p.category_id AND c.status='active'
 WHERE p.published_at IS NOT NULL AND p.withdrawn_at IS NULL AND d.state='ready'
), inserted AS (
 INSERT INTO products(legacy_design_id,type_id,code,slug,name,description,status,template_key,preview_image,metadata,published_at,video_publication_id)
 SELECT nextval('video_product_design_id')::integer,t.id,
   'VZH-V-'||upper(substr(replace(l.publication_id::text,'-',''),1,16)),
   'video-'||substr(replace(l.publication_id::text,'-',''),1,24),
   l.title,'Personalised 1080p video invitation · '||l.category,'active',l.template_key,
   '/video-invitations/'||l.publication_id::text||'/preview/?cover=1',
   jsonb_build_object('videoId',l.publication_id::text,'languages',jsonb_build_array('en'),'pageCount',1,'collection','video'),now(),l.publication_id
 FROM live l CROSS JOIN product_types t WHERE t.code='video-invitation'
 ON CONFLICT(video_publication_id) WHERE video_publication_id IS NOT NULL DO UPDATE SET
   name=excluded.name,description=excluded.description,status='active',template_key=excluded.template_key,
   preview_image=excluded.preview_image,metadata=excluded.metadata,published_at=excluded.published_at,updated_at=now()
 RETURNING id,video_publication_id
)
INSERT INTO product_variants(product_id,sku,name,is_default,unit_amount)
SELECT i.id,'VZH-V-'||upper(substr(replace(i.video_publication_id::text,'-',''),1,16))||'-MP4',
  'Personalised 1080p video',true,d.unit_amount
FROM inserted i JOIN admin_video_publications p ON p.id=i.video_publication_id
JOIN admin_video_drafts d ON d.id=p.draft_id
ON CONFLICT(sku) DO UPDATE SET unit_amount=excluded.unit_amount,status='active',updated_at=now();

UPDATE product_types SET status='available' WHERE code='video-invitation'
 AND EXISTS(SELECT 1 FROM products p WHERE p.video_publication_id IS NOT NULL AND p.status='active');
