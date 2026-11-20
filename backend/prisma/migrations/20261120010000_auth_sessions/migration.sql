BEGIN;

CREATE TABLE auth_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
  user_id uuid NOT NULL,
  access_token_hash char(64) NOT NULL UNIQUE,
  refresh_token_hash char(64) NOT NULL UNIQUE,
  access_expires_at timestamptz NOT NULL,
  refresh_expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, id),
  FOREIGN KEY (business_id, user_id) REFERENCES users(business_id, id),
  CHECK (refresh_expires_at >= access_expires_at)
);
CREATE INDEX auth_sessions_user_idx ON auth_sessions (business_id, user_id);
CREATE INDEX auth_sessions_expiry_idx ON auth_sessions (refresh_expires_at);
CREATE TRIGGER set_updated_at BEFORE UPDATE ON auth_sessions
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE password_reset_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
  user_id uuid NOT NULL,
  token_hash char(64) NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, id),
  FOREIGN KEY (business_id, user_id) REFERENCES users(business_id, id)
);
CREATE INDEX password_reset_tokens_user_idx ON password_reset_tokens (business_id, user_id);
CREATE INDEX password_reset_tokens_expiry_idx ON password_reset_tokens (expires_at);

INSERT INTO permissions (code, name) VALUES
  ('business.read', 'View business'),
  ('business.update', 'Update business'),
  ('business.usage.read', 'View business usage'),
  ('business.limits.read', 'View business limits')
ON CONFLICT (code) DO NOTHING;

INSERT INTO subscription_plans (
  code, name, billing_cycle, price, max_branches, max_warehouses,
  max_products, max_employees, feature_codes
) VALUES (
  'TRIAL', '14-day trial', 'MONTHLY', 0, 1, 2, 1000, 5,
  ARRAY['CATALOG', 'INVENTORY', 'POS', 'REPORTS']
) ON CONFLICT (code) DO NOTHING;

COMMIT;
