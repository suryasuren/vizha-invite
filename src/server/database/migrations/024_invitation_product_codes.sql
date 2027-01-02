-- Permanent product numbers. The ledger includes retired e-invitations and
-- historical purchases. Each format has its own sequence across all occasions.
LOCK TABLE public.products IN SHARE ROW EXCLUSIVE MODE;
ALTER TABLE public.admin_template_codes DROP CONSTRAINT admin_template_codes_code_check,
 ADD CONSTRAINT admin_template_codes_code_check CHECK (code ~ '^VI-0[1-4]-[0-9]{4}$');
INSERT INTO public.admin_template_codes(code)
 SELECT code FROM public.products WHERE code ~ '^VI-0[2-4]-[0-9]{4}$'
 UNION SELECT product_code FROM public.order_item_financials WHERE product_code ~ '^VI-0[2-4]-[0-9]{4}$'
 ON CONFLICT DO NOTHING;
CREATE INDEX admin_template_codes_by_type
 ON public.admin_template_codes (left(code,6), code DESC);

-- Allocate before insert so both the generated slug and the variant SKU can
-- use the same code. Only the catalogue owner can write products directly.
DROP TRIGGER reserve_template_code ON public.products;
CREATE OR REPLACE FUNCTION public.reserve_template_code() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE
 kind integer;
 prefix text;
 last_code text;
 number integer;
BEGIN
 IF TG_OP='UPDATE' THEN
   IF OLD.code=NEW.code AND OLD.type_id=NEW.type_id THEN RETURN NEW; END IF;
   IF OLD.code LIKE 'VI-%' THEN
     RAISE EXCEPTION 'An issued invitation code and its product type are permanent';
   END IF;
 END IF;
 -- Preserve unrelated legacy identifiers during catalogue maintenance.
 IF NEW.code IS NOT NULL AND NEW.code NOT LIKE 'VI-%' THEN RETURN NEW; END IF;
 SELECT CASE code WHEN 'digital-e-invitation' THEN 1 WHEN 'printed-card' THEN 2
                  WHEN 'video-invitation' THEN 3 WHEN 'web-invitation' THEN 4 END
 INTO kind FROM public.product_types WHERE id=NEW.type_id;
 IF kind IS NULL THEN RAISE EXCEPTION 'Unknown invitation product type'; END IF;
 prefix := 'VI-0' || kind || '-';
 PERFORM pg_advisory_xact_lock(72401,kind);
 IF NEW.code IS NULL THEN
   SELECT code INTO last_code FROM public.admin_template_codes
     WHERE left(code,6)=prefix ORDER BY code DESC LIMIT 1;
   number := coalesce(right(last_code,4)::integer,0)+1;
   IF number>9999 THEN RAISE EXCEPTION 'Product code range exhausted for %',prefix; END IF;
   NEW.code := prefix || lpad(number::text,4,'0');
   NEW.slug := coalesce(NEW.slug,lower(NEW.code));
 ELSE
   IF left(NEW.code,6)<>prefix OR NEW.code !~ '^VI-0[1-4]-[0-9]{4}$' OR right(NEW.code,4)='0000' THEN
     RAISE EXCEPTION 'Invitation code does not match product type';
   END IF;
   -- An explicit import may use INSERT ... ON CONFLICT(code) DO UPDATE.
   -- Only a currently existing product can be the target of that upsert.
   IF TG_OP='INSERT' AND EXISTS (SELECT 1 FROM public.products WHERE code=NEW.code)
     THEN RETURN NEW; END IF;
 END IF;
 INSERT INTO public.admin_template_codes(code) VALUES(NEW.code);
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.reserve_template_code() FROM PUBLIC;
CREATE TRIGGER reserve_template_code BEFORE INSERT OR UPDATE OF code,type_id ON public.products
 FOR EACH ROW EXECUTE FUNCTION public.reserve_template_code();

-- Convert only legacy video catalogue entries, oldest first. Keep publication
-- URLs, numeric cart IDs, variant IDs, order items and financial snapshots.
DO $$
DECLARE
 film record;
 assigned text;
BEGIN
 FOR film IN SELECT p.id,p.code FROM public.products p
   JOIN public.product_types t ON t.id=p.type_id
   WHERE t.code='video-invitation' AND p.code ~ '^VZH-V-[A-F0-9]{16}$'
   ORDER BY p.created_at,p.published_at,p.id
 LOOP
   UPDATE public.products SET code=NULL,updated_at=now()
     WHERE id=film.id RETURNING code INTO assigned;
   UPDATE public.product_variants SET sku=assigned||'-MP4',updated_at=now()
     WHERE product_id=film.id AND sku=film.code||'-MP4';
 END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.finalize_admin_template(upload_id uuid, actor_id text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
 source public.admin_template_uploads%ROWTYPE;
 product_code text;
 new_product uuid;
BEGIN
 SELECT * INTO source FROM public.admin_template_uploads WHERE id=upload_id FOR UPDATE;
 IF NOT FOUND OR source.created_by<>actor_id THEN RAISE EXCEPTION 'Upload not found'; END IF;
 IF source.state='complete' THEN RETURN source.product_id; END IF;
 IF source.state<>'uploading' OR source.source_sha256 IS NULL OR source.verified_at IS NULL
    OR (SELECT count(*) FROM jsonb_object_keys(source.parts)) <> ceil(source.bytes::numeric/524288)::integer THEN
   RAISE EXCEPTION 'Upload incomplete';
 END IF;
 IF EXISTS (SELECT 1 FROM generate_series(0,ceil(source.bytes::numeric/524288)::integer-1) part
   WHERE coalesce((source.parts->part::text->>'bytes')::integer,0) <> least(524288,source.bytes-part*524288)) THEN
   RAISE EXCEPTION 'Upload incomplete';
 END IF;
 PERFORM 1 FROM public.product_categories WHERE id=source.category_id AND status='active' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Category inactive'; END IF;
 INSERT INTO public.products(type_id,name,status)
 SELECT id,source.name,'draft' FROM public.product_types WHERE code='digital-e-invitation'
 RETURNING id,code INTO new_product,product_code;
 IF new_product IS NULL THEN RAISE EXCEPTION 'Digital invitation type missing'; END IF;
 INSERT INTO public.product_category_links(product_id,category_id) VALUES(new_product,source.category_id);
 INSERT INTO public.product_variants(product_id,sku,name,is_default,unit_amount)
 VALUES(new_product,product_code || '-DIGITAL','Digital invitation',true,source.unit_amount);
 UPDATE public.admin_template_uploads SET state='complete',product_id=new_product,completed_at=now() WHERE id=upload_id;
 RETURN new_product;
END $$;
REVOKE ALL ON FUNCTION public.finalize_admin_template(uuid,text) FROM PUBLIC;

-- Only derive a product from a reviewed publication. The application role
-- keeps read-only access to catalogue tables and no access to the ID sequence.
CREATE OR REPLACE FUNCTION public.sync_video_product(publication uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE
  review public.admin_video_publications%ROWTYPE;
  film public.admin_video_drafts%ROWTYPE;
  video_type uuid;
  category_name text;
  product_id_new uuid;
  design integer;
  product_code text;
BEGIN
  SELECT * INTO STRICT review FROM public.admin_video_publications
    WHERE id=publication AND rights_confirmed AND published_at IS NOT NULL
    FOR UPDATE;

  -- Serialize changes to the last active video and its type availability.
  SELECT id INTO STRICT video_type FROM public.product_types
    WHERE code='video-invitation' FOR UPDATE;
  IF review.withdrawn_at IS NOT NULL THEN
    UPDATE public.products SET status='archived',updated_at=now()
      WHERE video_publication_id=publication AND type_id=video_type
      RETURNING id INTO product_id_new;
    UPDATE public.product_variants SET status='archived',updated_at=now()
      WHERE product_id=product_id_new;
    UPDATE public.product_types SET status=CASE WHEN EXISTS (
      SELECT 1 FROM public.products WHERE type_id=video_type AND status='active'
    ) THEN 'available' ELSE 'coming_soon' END, updated_at=now()
      WHERE id=video_type;
    RETURN;
  END IF;

  SELECT * INTO STRICT film FROM public.admin_video_drafts
    WHERE id=review.draft_id AND proof_id=review.proof_id
      AND storage_scope=review.storage_scope AND template_key=review.template_key
      AND state='ready' AND requested IS NULL AND metadata->>'locale'='en-IN'
      AND (metadata->'clip'->>'duration')::int BETWEEN 5 AND 10
    FOR SHARE;
  SELECT name INTO STRICT category_name FROM public.product_categories
    WHERE id=review.category_id AND status='active' FOR SHARE;

  -- A publication is immutable. Republishing after withdrawal has a new UUID.
  IF EXISTS (SELECT 1 FROM public.products WHERE video_publication_id=publication) THEN
    RETURN;
  END IF;

  -- E-invitation publishing allocates max(legacy_design_id)+1 under this lock.
  -- It may have used the next sequence number since the previous video.
  LOCK TABLE public.products IN SHARE ROW EXCLUSIVE MODE;
  SELECT greatest(nextval('public.video_product_design_id'),coalesce(max(legacy_design_id),0)::bigint+1)
    INTO design FROM public.products;
  INSERT INTO public.products(legacy_design_id,type_id,slug,name,description,status,
                              template_key,preview_image,metadata,published_at,video_publication_id)
    VALUES (design,video_type,'video-'||substr(replace(publication::text,'-',''),1,24),
            film.title,'Personalised 1080p video invitation · '||category_name,'active',
            film.template_key,'/video-invitations/'||publication::text||'/preview/?cover=1',
            jsonb_build_object('videoId',publication,'languages',jsonb_build_array('en'),
                               'pageCount',1,'collection','video'),review.published_at,publication)
    RETURNING id,code INTO product_id_new,product_code;
  INSERT INTO public.product_variants(product_id,sku,name,is_default,unit_amount,status)
    VALUES(product_id_new,product_code||'-MP4','Personalised 1080p video',true,film.unit_amount,'active');
  UPDATE public.product_types SET status='available',updated_at=now() WHERE id=video_type;
END $$;
REVOKE ALL ON FUNCTION public.sync_video_product(uuid) FROM PUBLIC;
