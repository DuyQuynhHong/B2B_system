-- Run with the database owner after migrations, using psql -v runtime_role=retail_app.
-- Create the LOGIN role and password separately through your secrets mechanism.
-- Never use this script against a shared database without reviewing the role first.
\set ON_ERROR_STOP on
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO :"runtime_role";
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM :"runtime_role";
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO :"runtime_role";
REVOKE ALL ON TABLE _prisma_migrations FROM :"runtime_role";
REVOKE UPDATE, DELETE, TRUNCATE ON TABLE audit_logs FROM :"runtime_role";
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO :"runtime_role";
