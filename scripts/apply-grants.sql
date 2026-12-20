BEGIN;
DO $grants$
BEGIN
  EXECUTE format('REVOKE TEMPORARY, CREATE ON DATABASE %I FROM PUBLIC, app_runtime, backup_reader', current_database());
  EXECUTE format('GRANT CONNECT ON DATABASE %I TO app_runtime, backup_reader', current_database());
END $grants$;
REVOKE CREATE ON SCHEMA public FROM PUBLIC, app_runtime, backup_reader;
GRANT USAGE ON SCHEMA public TO app_runtime, backup_reader;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM app_runtime, backup_reader;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM app_runtime, backup_reader;
GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA public TO app_runtime;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO app_runtime;
REVOKE UPDATE ON audit_logs FROM app_runtime;
GRANT DELETE ON sessions, login_attempts TO app_runtime;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO backup_reader;
GRANT SELECT ON ALL SEQUENCES IN SCHEMA public TO backup_reader;
GRANT USAGE ON SCHEMA drizzle TO backup_reader;
GRANT SELECT ON ALL TABLES IN SCHEMA drizzle TO backup_reader;
GRANT SELECT ON ALL SEQUENCES IN SCHEMA drizzle TO backup_reader;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE ON TABLES TO app_runtime;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE ON SEQUENCES TO app_runtime;
ALTER DEFAULT PRIVILEGES IN SCHEMA public, drizzle GRANT SELECT ON TABLES TO backup_reader;
ALTER DEFAULT PRIVILEGES IN SCHEMA public, drizzle GRANT SELECT ON SEQUENCES TO backup_reader;
COMMIT;
