-- Only derive a product from a reviewed publication. The application role
-- keeps read-only access to catalogue tables and no access to the ID sequence.
CREATE FUNCTION public.sync_video_product(publication uuid) RETURNS void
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
  product_code := 'VZH-V-' || upper(substr(replace(publication::text,'-',''),1,16));
  INSERT INTO public.products(legacy_design_id,type_id,code,slug,name,description,status,
                              template_key,preview_image,metadata,published_at,video_publication_id)
    VALUES (design,video_type,product_code,'video-'||substr(replace(publication::text,'-',''),1,24),
            film.title,'Personalised 1080p video invitation · '||category_name,'active',
            film.template_key,'/video-invitations/'||publication::text||'/preview/?cover=1',
            jsonb_build_object('videoId',publication,'languages',jsonb_build_array('en'),
                               'pageCount',1,'collection','video'),review.published_at,publication)
    RETURNING id INTO product_id_new;
  INSERT INTO public.product_variants(product_id,sku,name,is_default,unit_amount,status)
    VALUES(product_id_new,product_code||'-MP4','Personalised 1080p video',true,film.unit_amount,'active');
  UPDATE public.product_types SET status='available',updated_at=now() WHERE id=video_type;
END $$;
REVOKE ALL ON FUNCTION public.sync_video_product(uuid) FROM PUBLIC;
