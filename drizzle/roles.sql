-- Run once as the project owner in a dedicated database. Replace BOTH placeholders locally.
BEGIN;
DO $roles$
DECLARE
  app_password text := '__APP_PASSWORD__';
  reader_password text := '__BACKUP_PASSWORD__';
BEGIN
  IF app_password LIKE '__APP%__' OR reader_password LIKE '__BACKUP%__' OR
     least(length(app_password), length(reader_password)) < 20 OR app_password = reader_password THEN
    RAISE EXCEPTION 'Set distinct random role passwords of at least 20 characters';
  END IF;
  EXECUTE format('CREATE ROLE app_runtime LOGIN PASSWORD %L', app_password);
  EXECUTE format('CREATE ROLE backup_reader LOGIN PASSWORD %L', reader_password);
END $roles$;
COMMIT;

-- Both results must be false. Local PostgreSQL has no neon_superuser role.
SELECT rolname, coalesce(pg_has_role(oid, to_regrole('neon_superuser'), 'MEMBER'), false) AS neon_superuser_member
FROM pg_roles WHERE rolname IN ('app_runtime', 'backup_reader');
