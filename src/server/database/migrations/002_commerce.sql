-- Application data is separate from Better Auth's identities and sessions.
CREATE TABLE user_profiles (
 user_id text PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 name text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 100),
 mobile text NOT NULL CHECK (mobile ~ '^\+[1-9][0-9]{7,14}$'),
 state text NOT NULL CHECK (char_length(state) BETWEEN 2 AND 80),
 whatsapp_mobile text NOT NULL CHECK (whatsapp_mobile ~ '^\+[1-9][0-9]{7,14}$'),
 onboarding_completed_at timestamptz NOT NULL DEFAULT now(),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE request_limits (key text PRIMARY KEY, count integer NOT NULL, expires_at timestamptz NOT NULL);
CREATE INDEX request_limits_expiry ON request_limits(expires_at);
CREATE INDEX auth_sessions_expiry ON auth_sessions("expiresAt");
CREATE INDEX auth_verifications_expiry ON auth_verifications("expiresAt");
CREATE UNIQUE INDEX users_email_case_insensitive ON users(lower(email));
CREATE UNIQUE INDEX auth_accounts_provider_identity ON auth_accounts("providerId", "accountId");
CREATE TABLE carts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id text NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
 revision integer NOT NULL DEFAULT 0 CHECK (revision >= 0), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE cart_items (
 cart_id uuid NOT NULL REFERENCES carts(id) ON DELETE CASCADE, item_id text NOT NULL,
 product_id integer NOT NULL, snapshot jsonb NOT NULL CHECK (jsonb_typeof(snapshot)='object'),
 updated_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(cart_id,item_id)
);
CREATE TABLE orders (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id text NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 provider_order_id text NOT NULL UNIQUE, receipt text NOT NULL UNIQUE,
 mode text NOT NULL CHECK(mode IN ('test','live')), currency text NOT NULL CHECK(currency='INR'),
 subtotal integer NOT NULL CHECK(subtotal >= 0), discount integer NOT NULL CHECK(discount >= 0),
 tax integer NOT NULL CHECK(tax >= 0), amount integer NOT NULL CHECK(amount > 0),
 status text NOT NULL DEFAULT 'created' CHECK(status IN ('created','pending','failed','paid','refunded')),
 billing_snapshot jsonb NOT NULL, coupon text,
 created_at timestamptz NOT NULL DEFAULT now(), paid_at timestamptz, updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK(amount = subtotal - discount + tax)
);
CREATE INDEX orders_user_history ON orders(user_id,created_at DESC,id DESC);
CREATE TABLE order_items (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), order_id uuid NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
 source_item_id text NOT NULL, product_id integer NOT NULL, product_name text NOT NULL,
 snapshot jsonb NOT NULL, UNIQUE(order_id,source_item_id)
);
CREATE TABLE payments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), order_id uuid NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
 provider_payment_id text NOT NULL UNIQUE, provider text NOT NULL DEFAULT 'razorpay' CHECK(provider='razorpay'),
 amount integer NOT NULL CHECK(amount > 0), currency text NOT NULL CHECK(currency='INR'),
 method text NOT NULL, status text NOT NULL CHECK(status IN ('authorized','captured','failed','refunded')),
 refunded_amount integer NOT NULL DEFAULT 0 CHECK(refunded_amount >= 0 AND refunded_amount <= amount),
 provider_created_at timestamptz, verified_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX payments_order ON payments(order_id);
CREATE TABLE account_audit_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id text REFERENCES users(id) ON DELETE SET NULL,
 event text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
-- Immutable purchase snapshots: subsequent edits cannot change purchased wording/prices.
CREATE FUNCTION prevent_order_item_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Order item snapshots are immutable'; END;
$$;
CREATE TRIGGER order_items_immutable BEFORE UPDATE OR DELETE ON order_items FOR EACH ROW EXECUTE FUNCTION prevent_order_item_change();
