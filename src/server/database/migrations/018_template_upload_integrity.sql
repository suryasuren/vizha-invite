-- Preserve issued identifiers across deletion, including pre-migration history.
CREATE TABLE admin_template_codes (
 code text PRIMARY KEY CHECK (code ~ '^VI-01-[0-9]{4}$')
);
ALTER TABLE admin_template_codes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON admin_template_codes FROM PUBLIC;
LOCK TABLE products IN SHARE ROW EXCLUSIVE MODE;
INSERT INTO admin_template_codes(code)
 SELECT code FROM products WHERE code ~ '^VI-01-[0-9]{4}$'
 UNION SELECT detail->>'code' FROM admin_template_events WHERE detail->>'code' ~ '^VI-01-[0-9]{4}$'
 UNION SELECT product_code FROM order_item_financials WHERE product_code ~ '^VI-01-[0-9]{4}$';

CREATE FUNCTION reserve_template_code() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 IF TG_OP='UPDATE' AND OLD.code=NEW.code THEN RETURN NEW; END IF;
 IF NEW.code ~ '^VI-01-[0-9]{4}$' THEN
   INSERT INTO public.admin_template_codes(code) VALUES(NEW.code);
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION reserve_template_code() FROM PUBLIC;
CREATE TRIGGER reserve_template_code AFTER INSERT OR UPDATE OF code ON products
 FOR EACH ROW EXECUTE FUNCTION reserve_template_code();

-- Old uploads have no browser digest. Do not attest to unverified bytes.
ALTER TABLE admin_template_uploads
 ADD COLUMN source_sha256 text CHECK(source_sha256 ~ '^[a-f0-9]{64}$'),
 ADD COLUMN verified_at timestamptz,
 ADD COLUMN last_activity timestamptz NOT NULL DEFAULT now();
CREATE UNIQUE INDEX admin_template_unique_source ON admin_template_uploads(source_sha256)
 WHERE source_sha256 IS NOT NULL AND state='complete';
CREATE INDEX admin_template_stale_uploads ON admin_template_uploads(last_activity)
 WHERE state<>'complete';

-- A tombstone prevents an old request or cleanup retry from reusing a key.
CREATE TABLE admin_template_cleanup (
 id uuid PRIMARY KEY,
 storage_scope text NOT NULL,
 attempts integer NOT NULL DEFAULT 0,
 retry_at timestamptz NOT NULL DEFAULT now(),
 cleaned_at timestamptz
);
ALTER TABLE admin_template_cleanup ENABLE ROW LEVEL SECURITY;
CREATE INDEX admin_template_cleanup_due ON admin_template_cleanup(retry_at) WHERE cleaned_at IS NULL;
CREATE FUNCTION admin_template_file_lifecycle() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 IF TG_OP='DELETE' THEN
   INSERT INTO public.admin_template_cleanup(id,storage_scope) VALUES(OLD.id,OLD.storage_scope);
   RETURN OLD;
 END IF;
 IF EXISTS(SELECT 1 FROM public.admin_template_cleanup WHERE id=NEW.id) THEN
   RAISE EXCEPTION 'Retired upload';
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION admin_template_file_lifecycle() FROM PUBLIC;
CREATE TRIGGER admin_template_file_lifecycle AFTER INSERT OR DELETE ON admin_template_uploads
 FOR EACH ROW EXECUTE FUNCTION admin_template_file_lifecycle();

CREATE OR REPLACE FUNCTION finalize_admin_template(upload_id uuid, actor_id text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
 source public.admin_template_uploads%ROWTYPE;
 number integer;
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
 LOCK TABLE public.products IN SHARE ROW EXCLUSIVE MODE;
 SELECT coalesce(max(right(code,4)::integer),0)+1 INTO number FROM public.admin_template_codes;
 IF number>9999 THEN RAISE EXCEPTION 'Product code range exhausted'; END IF;
 product_code := 'VI-01-' || lpad(number::text,4,'0');
 INSERT INTO public.products(type_id,code,slug,name,status)
 SELECT id,product_code,lower(product_code),source.name,'draft' FROM public.product_types WHERE code='digital-e-invitation'
 RETURNING id INTO new_product;
 IF new_product IS NULL THEN RAISE EXCEPTION 'Digital invitation type missing'; END IF;
 INSERT INTO public.product_category_links(product_id,category_id) VALUES(new_product,source.category_id);
 INSERT INTO public.product_variants(product_id,sku,name,is_default,unit_amount)
 VALUES(new_product,product_code || '-DIGITAL','Digital invitation',true,source.unit_amount);
 UPDATE public.admin_template_uploads SET state='complete',product_id=new_product,completed_at=now() WHERE id=upload_id;
 RETURN new_product;
END $$;
REVOKE ALL ON FUNCTION finalize_admin_template(uuid,text) FROM PUBLIC;
