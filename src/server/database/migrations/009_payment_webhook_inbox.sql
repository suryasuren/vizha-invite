CREATE TABLE payment_webhook_inbox (
  event_id text PRIMARY KEY CHECK (event_id ~ '^[A-Za-z0-9_-]{1,100}$'),
  payload_sha256 text NOT NULL CHECK (payload_sha256 ~ '^[a-f0-9]{64}$'),
  event_type text NOT NULL CHECK (event_type IN ('payment.captured','payment.failed','order.paid','refund.processed')),
  provider_order_id text NOT NULL CHECK (provider_order_id ~ '^order_[A-Za-z0-9]+$'),
  requires_record boolean NOT NULL,
  state text NOT NULL DEFAULT 'queued' CHECK (state IN ('queued','leased','processed','dead')),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 12),
  available_at timestamptz NOT NULL DEFAULT now(),
  lease_token uuid,
  lease_until timestamptz,
  received_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz,
  failure_code text CHECK (failure_code IN ('RECONCILIATION_FAILED','LEASE_EXPIRED')),
  CHECK ((state='leased' AND lease_token IS NOT NULL AND lease_until IS NOT NULL)
    OR (state<>'leased' AND lease_token IS NULL AND lease_until IS NULL)),
  CHECK ((state='processed') = (processed_at IS NOT NULL))
);
CREATE INDEX payment_webhook_ready ON payment_webhook_inbox(available_at,event_id) WHERE state='queued';
CREATE INDEX payment_webhook_expired ON payment_webhook_inbox(lease_until,event_id) WHERE state='leased';
ALTER TABLE payment_webhook_inbox ENABLE ROW LEVEL SECURITY;
