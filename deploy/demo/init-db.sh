#!/bin/sh
set -eu

psql --set ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<'SQL'
\getenv owner_password DEMO_OWNER_PASSWORD
\getenv runtime_password DEMO_RUNTIME_PASSWORD
CREATE ROLE retail_owner LOGIN PASSWORD :'owner_password';
CREATE ROLE retail_app LOGIN PASSWORD :'runtime_password';
ALTER DATABASE b2b_system OWNER TO retail_owner;
ALTER SCHEMA public OWNER TO retail_owner;
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO retail_app;
ALTER DEFAULT PRIVILEGES FOR ROLE retail_owner IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO retail_app;
ALTER DEFAULT PRIVILEGES FOR ROLE retail_owner IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO retail_app;
SQL
