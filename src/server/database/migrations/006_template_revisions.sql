-- Editable artwork is published as immutable revisions, independently of a release.
-- Only the product's current revision pointer changes when replacing a design.
CREATE TABLE product_template_revisions (
  product_id uuid NOT NULL REFERENCES products(id),
  revision text NOT NULL CHECK (revision ~ '^[a-zA-Z0-9-]{1,80}$'),
  document jsonb NOT NULL CHECK (jsonb_typeof(document)='object'),
  assets jsonb NOT NULL CHECK (jsonb_typeof(assets)='object'),
  source_archive jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(product_id,revision)
);
ALTER TABLE product_template_revisions ENABLE ROW LEVEL SECURITY;

-- Compatibility URLs for artwork already referenced by saved carts/orders.
CREATE TABLE catalogue_asset_aliases (
  path text PRIMARY KEY CHECK (path LIKE '/assets/%'),
  target_url text NOT NULL CHECK (target_url LIKE 'https://%'),
  sha256 text NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$')
);
ALTER TABLE catalogue_asset_aliases ENABLE ROW LEVEL SECURITY;
