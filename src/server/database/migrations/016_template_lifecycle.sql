-- A template can be deleted until it is published. After that customers may
-- hold it in carts, orders and saved invitations, so it is archived instead:
-- taken out of the catalogue, kept for everyone who already has it, and
-- restorable.

-- The audit trail outlives a deleted template: its events keep the template's
-- code and name in detail and lose only the link to the removed upload.
ALTER TABLE admin_template_events
 ALTER COLUMN upload_id DROP NOT NULL,
 ALTER COLUMN revision DROP NOT NULL,
 DROP CONSTRAINT admin_template_events_upload_id_fkey,
 ADD CONSTRAINT admin_template_events_upload_id_fkey
   FOREIGN KEY (upload_id) REFERENCES admin_template_uploads(id) ON DELETE SET NULL,
 DROP CONSTRAINT admin_template_events_action_check,
 ADD CONSTRAINT admin_template_events_action_check
   CHECK (action IN ('translated','approved','withdrawn','published','deleted','archived','restored'));

CREATE FUNCTION delete_admin_template(upload_id uuid, actor_id text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE
 source public.admin_template_uploads%ROWTYPE;
 product public.products%ROWTYPE;
BEGIN
 SELECT * INTO source FROM public.admin_template_uploads WHERE id=upload_id FOR UPDATE;
 IF NOT FOUND OR source.state<>'complete' THEN RAISE EXCEPTION 'Template not found'; END IF;
 SELECT * INTO product FROM public.products WHERE id=source.product_id FOR UPDATE;
 IF product.status<>'draft'
    OR EXISTS (SELECT 1 FROM public.product_template_revisions WHERE product_id=product.id) THEN
   RAISE EXCEPTION 'Published templates cannot be deleted';
 END IF;
 INSERT INTO public.admin_template_events(upload_id,action,actor,revision,detail)
 VALUES(upload_id,'deleted',actor_id,source.preparation->>'revision',
   jsonb_build_object('code',product.code,'name',source.name,'filename',source.filename));
 DELETE FROM public.admin_template_uploads WHERE id=upload_id;
 DELETE FROM public.product_variants WHERE product_id=product.id;
 DELETE FROM public.product_category_links WHERE product_id=product.id;
 DELETE FROM public.products WHERE id=product.id;
END $$;
REVOKE ALL ON FUNCTION delete_admin_template(uuid,text) FROM PUBLIC;

-- listed=false archives a published template; listed=true restores it.
-- Repeating either is a no-op.
CREATE FUNCTION list_admin_template(upload_id uuid, actor_id text, listed boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE
 source public.admin_template_uploads%ROWTYPE;
 product public.products%ROWTYPE;
 target text := CASE WHEN listed THEN 'active' ELSE 'archived' END;
BEGIN
 SELECT * INTO source FROM public.admin_template_uploads WHERE id=upload_id FOR UPDATE;
 IF NOT FOUND OR source.state<>'complete' THEN RAISE EXCEPTION 'Template not found'; END IF;
 SELECT * INTO product FROM public.products WHERE id=source.product_id FOR UPDATE;
 IF product.status=target THEN RETURN; END IF;
 IF product.status NOT IN ('active','archived') THEN
   RAISE EXCEPTION 'Only published templates can be archived or restored';
 END IF;
 UPDATE public.products SET status=target,updated_at=now() WHERE id=product.id;
 INSERT INTO public.admin_template_events(upload_id,action,actor,revision,detail)
 VALUES(upload_id,CASE WHEN listed THEN 'restored' ELSE 'archived' END,actor_id,
   product.metadata->>'templateRevision',jsonb_build_object('code',product.code));
END $$;
REVOKE ALL ON FUNCTION list_admin_template(uuid,text,boolean) FROM PUBLIC;
