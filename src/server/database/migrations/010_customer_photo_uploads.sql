CREATE TABLE customer_photo_uploads (
  id uuid PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  sha256 text NOT NULL CHECK (sha256 ~ '^[a-f0-9]{64}$'),
  bytes integer NOT NULL CHECK (bytes BETWEEN 1 AND 5242880),
  mime_type text NOT NULL CHECK (mime_type IN ('image/png','image/jpeg','image/webp')),
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 70),
  collection text NOT NULL DEFAULT '' CHECK (length(collection) <= 40),
  state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','complete','deleting')),
  parts jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(parts)='object'),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '7 days',
  completed_at timestamptz,
  CHECK ((state='complete') = (completed_at IS NOT NULL))
);
CREATE UNIQUE INDEX customer_photo_identity ON customer_photo_uploads(user_id,sha256) WHERE state <> 'deleting';
CREATE INDEX customer_photo_cleanup ON customer_photo_uploads(expires_at,id) WHERE state <> 'complete';
ALTER TABLE customer_photo_uploads ENABLE ROW LEVEL SECURITY;
