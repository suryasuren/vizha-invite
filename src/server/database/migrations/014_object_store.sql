-- Durable key/value objects for hosts without Netlify Blobs (for example Render).
-- Values are opaque text: payment and delivery records are already encrypted by
-- the application before they reach this table. Keys use byte ordering so prefix
-- listings ("logs/2026-12-11/") are stable.
CREATE TABLE object_store (
  store text NOT NULL CHECK (store ~ '^[a-z0-9-]{1,80}$'),
  key text COLLATE "C" NOT NULL CHECK (length(key) BETWEEN 1 AND 600),
  value text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (store, key)
);
ALTER TABLE object_store ENABLE ROW LEVEL SECURITY;
