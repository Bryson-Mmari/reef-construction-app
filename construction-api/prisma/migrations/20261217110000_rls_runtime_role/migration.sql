-- A non-owner role for the API. Row-level security applies to it; the owner
-- (and superuser) would bypass it.
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'reef_app') THEN
    CREATE ROLE reef_app NOLOGIN;
  END IF;
END
$$;

GRANT USAGE ON SCHEMA public TO reef_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO reef_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO reef_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO reef_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO reef_app;

-- The audit log is append-only for the API role.
REVOKE UPDATE, DELETE ON "AuditLog" FROM reef_app;
