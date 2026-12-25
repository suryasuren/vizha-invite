-- Approval binds a specific watermarked proof to its catalogue cover.
-- Withdrawal retires the public URL permanently, including on republication.
CREATE TABLE admin_video_publications (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 draft_id uuid NOT NULL REFERENCES admin_video_drafts(id) ON DELETE RESTRICT,
 storage_scope text NOT NULL,
 template_key text NOT NULL,
 proof_id uuid NOT NULL,
 cover_sha256 text NOT NULL CHECK (cover_sha256 ~ '^[0-9a-f]{64}$'),
 category_id uuid NOT NULL REFERENCES product_categories(id) ON DELETE RESTRICT,
 reviewed_by text NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 reviewed_at timestamptz NOT NULL DEFAULT now(),
 rights_confirmed boolean NOT NULL CHECK (rights_confirmed),
 published_by text REFERENCES users(id) ON DELETE RESTRICT,
 published_at timestamptz,
 withdrawn_by text REFERENCES users(id) ON DELETE RESTRICT,
 withdrawn_at timestamptz,
 CHECK ((published_at IS NULL) = (published_by IS NULL)),
 CHECK ((withdrawn_at IS NULL) = (withdrawn_by IS NULL))
);
ALTER TABLE admin_video_publications ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX video_current_review ON admin_video_publications(draft_id) WHERE withdrawn_at IS NULL;
CREATE UNIQUE INDEX video_live_revision ON admin_video_publications(storage_scope,template_key)
 WHERE published_at IS NOT NULL AND withdrawn_at IS NULL;
CREATE INDEX video_catalogue ON admin_video_publications(storage_scope,published_at DESC,id DESC)
 WHERE published_at IS NOT NULL AND withdrawn_at IS NULL;
