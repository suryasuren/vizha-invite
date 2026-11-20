-- Transactional outbox: one delivery intent per immutable purchased invitation.
CREATE TABLE delivery_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_item_id uuid NOT NULL UNIQUE REFERENCES order_items(id) ON DELETE RESTRICT,
  state text NOT NULL DEFAULT 'queued' CHECK (state IN ('queued','leased','sending','accepted','uncertain','dead','cancelled')),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5),
  available_at timestamptz NOT NULL DEFAULT now(),
  lease_token uuid,
  lease_until timestamptz,
  payload_sha256 text CHECK (payload_sha256 ~ '^[0-9a-f]{64}$'),
  provider_message_id text CHECK (length(provider_message_id) BETWEEN 1 AND 128),
  failure_code text CHECK (failure_code ~ '^[A-Z_]{1,64}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((state IN ('leased','sending') AND lease_token IS NOT NULL AND lease_until IS NOT NULL)
    OR (state NOT IN ('leased','sending') AND lease_token IS NULL AND lease_until IS NULL)),
  CHECK (state NOT IN ('sending','accepted','uncertain') OR payload_sha256 IS NOT NULL),
  CHECK (state <> 'accepted' OR provider_message_id IS NOT NULL)
);
CREATE INDEX delivery_jobs_ready ON delivery_jobs(available_at,id) WHERE state='queued';
CREATE INDEX delivery_jobs_expired ON delivery_jobs(lease_until,id) WHERE state IN ('leased','sending');
ALTER TABLE delivery_jobs ENABLE ROW LEVEL SECURITY;
