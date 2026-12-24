-- Membership requires verification of the exact email via the existing OTP flow.
-- Owners come only from server configuration. A row grants library read access.
CREATE TABLE admin_members (
  email text PRIMARY KEY CHECK(email = lower(btrim(email)) AND length(email) BETWEEN 3 AND 254),
  upload boolean NOT NULL DEFAULT false,
  review boolean NOT NULL DEFAULT false,
  publish boolean NOT NULL DEFAULT false,
  version uuid NOT NULL DEFAULT gen_random_uuid(),
  invited_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE admin_members ENABLE ROW LEVEL SECURITY;
CREATE INDEX admin_members_recent ON admin_members(invited_at DESC,email);

-- Keep a record even after revocation. No sign-in codes or invitation secrets.
CREATE TABLE admin_access_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor text NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  email text NOT NULL,
  action text NOT NULL CHECK (action IN ('invite','update','revoke','resend')),
  upload boolean NOT NULL,
  review boolean NOT NULL,
  publish boolean NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE admin_access_events ENABLE ROW LEVEL SECURITY;
