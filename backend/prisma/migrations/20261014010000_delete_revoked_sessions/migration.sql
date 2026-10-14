DROP INDEX IF EXISTS auth_sessions_user_id_revoked_at_idx;
ALTER TABLE auth_sessions DROP COLUMN revoked_at;
CREATE INDEX auth_sessions_user_id_idx ON auth_sessions(user_id);
