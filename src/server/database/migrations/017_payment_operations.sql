-- Historical order snapshots are immutable. New observations are tied to provider IDs.
ALTER TABLE payment_webhook_inbox DROP CONSTRAINT payment_webhook_inbox_event_type_check,
 ADD COLUMN resource_id text CHECK (resource_id ~ '^(rfnd|disp)_[A-Za-z0-9]{1,80}$'),
 ADD CONSTRAINT payment_webhook_inbox_event_type_check CHECK (event_type IN (
 'payment.authorized','payment.captured','payment.failed','order.paid',
 'refund.created','refund.processed','refund.failed','refund.speed_changed',
 'payment.dispute.created','payment.dispute.won','payment.dispute.lost','payment.dispute.closed',
 'payment.dispute.under_review','payment.dispute.action_required'));
ALTER TABLE orders ADD COLUMN check_after timestamptz DEFAULT now(),
 ADD COLUMN check_failures integer NOT NULL DEFAULT 0;
CREATE INDEX payment_check_due ON orders(mode,check_after,id) WHERE check_after IS NOT NULL;
CREATE TABLE refund_reviews (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 order_id uuid NOT NULL REFERENCES orders(id), payment_id text NOT NULL REFERENCES payments(provider_payment_id),
 item_id uuid REFERENCES order_items(id), amount integer NOT NULL CHECK(amount>0),
 ticket text UNIQUE NOT NULL CHECK(ticket ~ '^[A-Za-z0-9_-]{4,64}$'),
 reason text NOT NULL CHECK(reason IN ('duplicate','delivery','design','cancellation','other')),
 requested_by text NOT NULL REFERENCES users(id), requested_at timestamptz NOT NULL DEFAULT now(),
 decision text CHECK(decision IN ('approved','rejected')), reviewer text REFERENCES users(id), decided_at timestamptz,
 CHECK ((decision IS NULL AND reviewer IS NULL AND decided_at IS NULL) OR
        (decision IS NOT NULL AND reviewer IS NOT NULL AND decided_at IS NOT NULL))
);
CREATE INDEX refund_reviews_order ON refund_reviews(order_id);
CREATE TABLE payment_refunds (
 id text PRIMARY KEY CHECK(id ~ '^rfnd_[A-Za-z0-9]{1,80}$'),
 payment_id text NOT NULL REFERENCES payments(provider_payment_id),
 review_id uuid UNIQUE REFERENCES refund_reviews(id),
 amount integer NOT NULL CHECK(amount>0), status text NOT NULL CHECK(status IN ('pending','processed','failed')),
 bank_reference text, initiated_at timestamptz NOT NULL, updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX payment_refunds_payment ON payment_refunds(payment_id);
CREATE TABLE payment_disputes (
 id text PRIMARY KEY CHECK(id ~ '^disp_[A-Za-z0-9]{1,80}$'),
 payment_id text NOT NULL REFERENCES payments(provider_payment_id), amount integer NOT NULL CHECK(amount>0),
 status text NOT NULL, respond_by timestamptz, updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE payment_notices (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), order_id uuid NOT NULL REFERENCES orders(id),
 kind text NOT NULL, reference text NOT NULL, amount integer NOT NULL CHECK(amount>0),
 state text NOT NULL DEFAULT 'queued' CHECK(state IN ('queued','sending','accepted','uncertain','superseded')),
 available_at timestamptz NOT NULL DEFAULT now(), created_at timestamptz NOT NULL DEFAULT now(),
 attempts integer NOT NULL DEFAULT 0, provider_id text, UNIQUE(order_id,kind,reference)
);
CREATE INDEX payment_notices_due ON payment_notices(state,available_at);
CREATE TABLE settlement_days (
 mode text NOT NULL CHECK(mode IN ('test','live')), day date NOT NULL, checked_at timestamptz,
 next_check timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(mode,day)
);
CREATE TABLE settlement_entries (
 mode text NOT NULL, day date NOT NULL, entity_id text NOT NULL, kind text NOT NULL, settlement_id text,
 amount bigint NOT NULL, credit bigint NOT NULL, debit bigint NOT NULL, fee bigint NOT NULL,
 issue text, PRIMARY KEY(mode,day,entity_id), FOREIGN KEY(mode,day) REFERENCES settlement_days(mode,day)
);
CREATE INDEX settlement_entity ON settlement_entries(mode,entity_id);
ALTER TABLE refund_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_disputes ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_notices ENABLE ROW LEVEL SECURITY;
ALTER TABLE settlement_days ENABLE ROW LEVEL SECURITY;
ALTER TABLE settlement_entries ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION preserve_refund_decision() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.decision IS NOT NULL THEN RAISE EXCEPTION 'Refund decision already recorded'; END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER refund_decision_once BEFORE UPDATE ON refund_reviews
 FOR EACH ROW EXECUTE FUNCTION preserve_refund_decision();
