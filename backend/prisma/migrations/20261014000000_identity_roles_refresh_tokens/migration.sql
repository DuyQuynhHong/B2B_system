-- Replace editable roles with the seven fixed API roles, preserving user assignments.
-- Abort before dropping the old table if a role name cannot be mapped.
BEGIN;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM roles
    WHERE upper(btrim(name)) NOT IN
      ('ADMIN', 'MANAGER', 'SALES', 'PURCHASING', 'WAREHOUSE', 'DELIVERY', 'ACCOUNTANT')
  ) THEN
    RAISE EXCEPTION 'Unknown role name in roles; map it to a fixed user_role before migrating';
  END IF;
END $$;

CREATE TYPE user_role AS ENUM (
  'ADMIN', 'MANAGER', 'SALES', 'PURCHASING', 'WAREHOUSE', 'DELIVERY', 'ACCOUNTANT'
);

ALTER TABLE users ADD COLUMN role user_role;

UPDATE users AS u
SET role = upper(btrim(r.name))::user_role
FROM roles AS r
WHERE u.role_id = r.id;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM users WHERE role IS NULL) THEN
    RAISE EXCEPTION 'A user could not be assigned a fixed user_role';
  END IF;
END $$;

ALTER TABLE users ALTER COLUMN role SET NOT NULL;
CREATE INDEX idx_users_role ON users(role);
ALTER TABLE users DROP COLUMN role_id;
DROP TABLE roles;

-- Keep consumed tokens for replay detection. Store only a hash of each opaque token.
CREATE TABLE refresh_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash varchar(64) NOT NULL UNIQUE,
  family_id uuid NOT NULL,
  expires_at timestamptz NOT NULL,
  family_expires_at timestamptz NOT NULL,
  used_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT refresh_tokens_token_hash_format CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  CONSTRAINT refresh_tokens_expires_after_create CHECK (expires_at > created_at),
  CONSTRAINT refresh_tokens_family_expiry CHECK (family_expires_at >= expires_at)
);

CREATE INDEX idx_refresh_tokens_user_id ON refresh_tokens(user_id);
CREATE INDEX idx_refresh_tokens_family_id ON refresh_tokens(family_id);
CREATE INDEX idx_refresh_tokens_expires_at ON refresh_tokens(expires_at);

COMMIT;
