-- Publishing may add reviewed translations: the prepared revision then lists
-- its languages (the template's own first) and a card image for each. A
-- revision without them publishes in its own language only, as before.
CREATE OR REPLACE FUNCTION publish_admin_template(upload_id uuid, expected_revision text) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE
 source public.admin_template_uploads%ROWTYPE;
 product public.products%ROWTYPE;
 prepared jsonb;
 design integer;
 languages jsonb;
 images jsonb;
BEGIN
 SELECT * INTO source FROM public.admin_template_uploads WHERE id=upload_id FOR UPDATE;
 IF NOT FOUND OR source.state<>'complete' THEN RAISE EXCEPTION 'Completed upload required'; END IF;
 prepared := source.preparation;
 IF prepared IS NULL OR prepared->>'revision' IS DISTINCT FROM expected_revision
    OR jsonb_typeof(prepared->'document')<>'object'
    OR jsonb_array_length(prepared->'document'->'layers')<1
    OR coalesce(prepared->>'preview','')='' THEN RAISE EXCEPTION 'Prepared revision required'; END IF;
 languages := jsonb_build_array(coalesce(prepared->'document'->>'language','ta'));
 images := '{}'::jsonb;
 IF prepared ? 'languages' THEN
  languages := prepared->'languages';
  images := coalesce(prepared->'languageImages','{}'::jsonb);
  IF jsonb_typeof(languages)<>'array' OR jsonb_array_length(languages) NOT BETWEEN 1 AND 6
     OR languages->>0 IS DISTINCT FROM coalesce(prepared->'document'->>'language','ta')
     OR EXISTS (SELECT 1 FROM jsonb_array_elements(languages) l WHERE jsonb_typeof(l)<>'string' OR l#>>'{}' NOT IN ('ta','en','hi','kn','te','ml'))
     OR (SELECT count(DISTINCT l) FROM jsonb_array_elements(languages) l)<>jsonb_array_length(languages)
     OR jsonb_typeof(images)<>'object'
     OR EXISTS (SELECT 1 FROM jsonb_each(images) i WHERE NOT languages ? i.key OR jsonb_typeof(i.value)<>'string' OR i.value#>>'{}' !~ '^/assets/[A-Za-z0-9/._-]+$')
  THEN RAISE EXCEPTION 'Invalid template languages'; END IF;
 END IF;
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
 metadata=metadata || jsonb_build_object('templateRevision',expected_revision,'languages',languages,'languageImages',images,'pageCount',1+jsonb_array_length(prepared->'document'->'pages'),'componentEditable',true)
 WHERE id=product.id;
 UPDATE public.product_variants SET status='active' WHERE product_id=product.id AND is_default;
 UPDATE public.admin_template_uploads SET preparation=prepared,preparation_error=NULL WHERE id=source.id;
 RETURN design;
END $$;
REVOKE ALL ON FUNCTION publish_admin_template(uuid,text) FROM PUBLIC;

-- AI translation runs as a background job: one row per request, at most one
-- queued or running job per template language (a second request returns the
-- first). A worker claims a job with a lease; a job whose worker stopped is
-- claimed again after its lease ends, up to three attempts.
CREATE TABLE admin_translation_jobs (
 id uuid PRIMARY KEY,
 upload_id uuid NOT NULL REFERENCES admin_template_uploads(id) ON DELETE CASCADE,
 language text NOT NULL CHECK (language IN ('ta','en','hi','kn','te','ml')),
 base_revision text NOT NULL CHECK (base_revision ~ '^[a-f0-9]{64}$'),
 requested_by text NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 state text NOT NULL DEFAULT 'queued' CHECK (state IN ('queued','running','done','failed')),
 attempts integer NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 3),
 available_at timestamptz NOT NULL DEFAULT now(),
 lease_until timestamptz,
 error text CHECK (length(error) <= 500),
 usage jsonb CHECK (usage IS NULL OR jsonb_typeof(usage)='object'),
 created_at timestamptz NOT NULL DEFAULT now(),
 started_at timestamptz,
 finished_at timestamptz,
 CHECK ((state='running') = (lease_until IS NOT NULL)),
 CHECK ((state IN ('done','failed')) = (finished_at IS NOT NULL))
);
CREATE UNIQUE INDEX admin_translation_jobs_active ON admin_translation_jobs(upload_id,language) WHERE state IN ('queued','running');
CREATE INDEX admin_translation_jobs_due ON admin_translation_jobs(available_at) WHERE state IN ('queued','running');
CREATE INDEX admin_translation_jobs_recent ON admin_translation_jobs(upload_id,created_at DESC);
ALTER TABLE admin_translation_jobs ENABLE ROW LEVEL SECURITY;

-- Who did what to a template's languages, and when. Append-only: the
-- application may insert and read, never change or delete.
CREATE TABLE admin_template_events (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 upload_id uuid NOT NULL REFERENCES admin_template_uploads(id) ON DELETE CASCADE,
 language text CHECK (language IN ('ta','en','hi','kn','te','ml')),
 action text NOT NULL CHECK (action IN ('translated','approved','withdrawn','published')),
 actor text NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 revision text NOT NULL CHECK (revision ~ '^[a-f0-9]{64}$'),
 detail jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(detail)='object'),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX admin_template_events_upload ON admin_template_events(upload_id,created_at DESC);
ALTER TABLE admin_template_events ENABLE ROW LEVEL SECURITY;
