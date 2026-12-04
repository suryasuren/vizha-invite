-- Preparation is private; publishing atomically installs an immutable revision.
ALTER TABLE admin_template_uploads
 ADD COLUMN preparation jsonb,
 ADD COLUMN preparation_error text;
CREATE INDEX template_source_digest ON product_template_revisions ((source_archive->>'sourceSha256'));
CREATE FUNCTION publish_admin_template(upload_id uuid, expected_revision text) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE
 source public.admin_template_uploads%ROWTYPE;
 product public.products%ROWTYPE;
 prepared jsonb;
 design integer;
BEGIN
 SELECT * INTO source FROM public.admin_template_uploads WHERE id=upload_id FOR UPDATE;
 IF NOT FOUND OR source.state<>'complete' THEN RAISE EXCEPTION 'Completed upload required'; END IF;
 prepared := source.preparation;
 IF prepared IS NULL OR prepared->>'revision' IS DISTINCT FROM expected_revision
    OR jsonb_typeof(prepared->'document')<>'object'
    OR jsonb_array_length(prepared->'document'->'layers')<1
    OR coalesce(prepared->>'preview','')='' THEN RAISE EXCEPTION 'Prepared revision required'; END IF;
 PERFORM 1 FROM public.product_categories WHERE id=source.category_id AND status='active' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Category inactive'; END IF;
 LOCK TABLE public.products IN SHARE ROW EXCLUSIVE MODE;
 SELECT * INTO product FROM public.products WHERE id=source.product_id FOR UPDATE;
 IF product.status='active' AND product.metadata->>'templateRevision'=expected_revision THEN RETURN product.legacy_design_id; END IF;
 IF product.status<>'draft' THEN RAISE EXCEPTION 'Only drafts may be published'; END IF;
 SELECT coalesce(max(legacy_design_id),0)+1 INTO design FROM public.products;
 prepared := jsonb_set(prepared,'{document,design}',to_jsonb(design));
 prepared := jsonb_set(prepared,'{document,pages}',coalesce((SELECT jsonb_agg(jsonb_set(p,'{design}',to_jsonb(design))) FROM jsonb_array_elements(prepared->'document'->'pages') p),'[]'::jsonb));
 INSERT INTO public.product_template_revisions(product_id,revision,document,assets,source_archive)
 VALUES(product.id,expected_revision,prepared->'document',prepared->'assets',jsonb_build_object('adminUploadId',source.id,'sourceSha256',prepared->>'sourceSha256','sourceBytes',source.bytes));
 UPDATE public.products SET legacy_design_id=design,status='active',preview_image=prepared->>'preview',
 template_key=lower(product.code),published_at=now(),updated_at=now(),
 metadata=metadata || jsonb_build_object('templateRevision',expected_revision,'languages',jsonb_build_array(prepared->'document'->>'language'),'pageCount',1+jsonb_array_length(prepared->'document'->'pages'),'componentEditable',true)
 WHERE id=product.id;
 UPDATE public.product_variants SET status='active' WHERE product_id=product.id AND is_default;
 UPDATE public.admin_template_uploads SET preparation=prepared,preparation_error=NULL WHERE id=source.id;
 RETURN design;
END $$;
REVOKE ALL ON FUNCTION publish_admin_template(uuid,text) FROM PUBLIC;
