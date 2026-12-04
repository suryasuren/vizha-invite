-- Source PSDs are private drafts, never executable storefront templates.
CREATE TABLE admin_template_uploads (
 id uuid PRIMARY KEY,
 created_by text NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 name text NOT NULL CHECK (length(name) BETWEEN 1 AND 200),
 category_id uuid NOT NULL REFERENCES product_categories(id) ON DELETE RESTRICT,
 unit_amount integer NOT NULL CHECK (unit_amount BETWEEN 1 AND 100000000),
 filename text NOT NULL CHECK (length(filename) BETWEEN 5 AND 180),
 bytes integer NOT NULL CHECK (bytes BETWEEN 30 AND 104857600),
 storage_scope text NOT NULL,
 state text NOT NULL DEFAULT 'uploading' CHECK (state IN ('uploading','complete','deleting')),
 parts jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(parts)='object'),
 product_id uuid UNIQUE REFERENCES products(id) ON DELETE RESTRICT,
 created_at timestamptz NOT NULL DEFAULT now(),
 completed_at timestamptz,
 CHECK ((state='complete') = (product_id IS NOT NULL)),
 CHECK ((state='complete') = (completed_at IS NOT NULL))
);
CREATE INDEX admin_templates_list ON admin_template_uploads(created_at DESC,id DESC) WHERE state='complete';
CREATE INDEX admin_templates_owner ON admin_template_uploads(created_by,state);
ALTER TABLE admin_template_uploads ENABLE ROW LEVEL SECURITY;

-- Keep the application role's existing read-only catalogue grants. This narrow
-- function can create only a private draft from a complete, owned PSD upload.
CREATE FUNCTION finalize_admin_template(upload_id uuid, actor_id text) RETURNS uuid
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
 IF source.state<>'uploading'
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
 SELECT coalesce(max(right(code,4)::integer),0)+1 INTO number FROM public.products WHERE code ~ '^VI-01-[0-9]{4}$';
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
