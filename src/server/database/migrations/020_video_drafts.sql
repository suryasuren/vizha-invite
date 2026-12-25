-- Private source objects live in the configured template bucket. A video draft
-- never consumes an e-invite code or grants publication or purchase rights.
CREATE TABLE admin_video_drafts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 created_by text NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 title text NOT NULL CHECK(length(title) BETWEEN 1 AND 120),
 unit_amount integer NOT NULL CHECK(unit_amount BETWEEN 1 AND 100000000),
 storage_scope text NOT NULL,
 source_sha256 text NOT NULL CHECK(source_sha256 ~ '^[0-9a-f]{64}$'),
 bytes bigint NOT NULL CHECK(bytes BETWEEN 30 AND 2147483648),
 parts jsonb NOT NULL DEFAULT '{}' CHECK(jsonb_typeof(parts)='object'),
 state text NOT NULL DEFAULT 'uploading' CHECK(state IN ('uploading','queued','working','ready','failed','deleting')),
 template_key text,
 revision integer CHECK(revision>0),
 metadata jsonb,
 requested jsonb,
 proof_id uuid,
 proof_bytes integer,
 proof_sha256 jsonb,
 lease uuid,
 attempts smallint NOT NULL DEFAULT 0,
 available_at timestamptz NOT NULL DEFAULT now(),
 error text,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(storage_scope,source_sha256),
 UNIQUE(storage_scope,template_key,revision),
 CHECK ((state='working')=(lease IS NOT NULL)),
 CHECK (state<>'ready' OR (proof_id IS NOT NULL AND metadata IS NOT NULL))
);
ALTER TABLE admin_video_drafts ENABLE ROW LEVEL SECURITY;
CREATE INDEX admin_video_queue ON admin_video_drafts(storage_scope,available_at) WHERE state IN ('queued','working','deleting');
CREATE INDEX admin_video_library ON admin_video_drafts(storage_scope,created_at DESC);
