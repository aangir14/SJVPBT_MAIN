# Database operations

## Assumptions

Use a dedicated Postgres 18 database and the same owner for all migrations. The business schema is public. Drizzle tracks migrations in drizzle. The grants script revokes public schema creation and database TEMP/CREATE privileges, so review other clients before sharing this database. Only the app service gets the pooled runtime URL. Owner tools run on a trusted workstation. All connections require verified TLS.

## First setup or conversion

1. For a populated database, stop writes and follow the backup ritual below first. Check old usernames against the sign-in rules in [SECURITY.md](../SECURITY.md). Check for duplicate usernames with `select lower(username), count(*) from users group by 1 having count(*) > 1`. Resolve duplicates, overlong strings and invalid amounts against the paper records. Migration 0002 signs everyone out, requires password changes and disables the old staff-role account named staff. Reset its password before reactivation. Review any historical demo data with the trust before launch.
2. As owner in the Neon SQL Editor, replace both placeholders in [roles.sql](../drizzle/roles.sql) with distinct generated passwords (32 random URL-safe characters or more) in a private copy. Run once. Keep the copy out of Git. Both membership results must be false. For a populated database without roles, first grant the backup reader USAGE on public and drizzle plus SELECT on all their tables and sequences, then take the pre-migration backup. Create roles using SQL, since [console-created roles can inherit elevated privileges](https://neon.com/docs/manage/roles).
3. Set DATABASE_URL_UNPOOLED to the direct owner URL locally. Set DATABASE_URL to the app_runtime URL with the -pooler hostname. Use sslmode=verify-full. Percent-encode reserved characters in credentials. Never give Render the owner or backup credentials. Run `npm ci`, then `npm run db:migrate`. This runs Drizzle Kit followed by [apply-grants.sql](../scripts/apply-grants.sql). If grants fail, keep traffic stopped, correct the roles and rerun the same command. Confirm both roles can read the expected tables and verify write restrictions using SECURITY.md.
4. For disposable development only, set SEED_ALLOWED_HOST to the exact direct development hostname, SEED_ADMIN_USERNAME and SEED_ADMIN_PASSWORD. Run `npm run db:seed`. Production mode, wrong hosts and missing hosts are refused. Never allow-list a production endpoint. The staff demo password is random and discarded.
5. For an empty real database, avoid all sample data. Set the temporary admin password in a private local SEED_ADMIN_PASSWORD variable. Generate the hash locally with `node --env-file=.env.local -e "require('@node-rs/argon2').hash(process.env.SEED_ADMIN_PASSWORD,{algorithm:2,memoryCost:19456,timeCost:2,parallelism:1}).then(console.log)"`. Use a unique random password of at least 20 characters. As owner, run the following once with the resulting hash, then remove the variable and change the password on first login.

```sql
WITH created AS (
  INSERT INTO users (username, display_name, role, password_hash, must_change_password)
  VALUES ('admin', 'Trust Administrator', 'admin', '__ARGON2ID_HASH__', true)
  RETURNING id, username, role
)
INSERT INTO audit_logs (user_id, action, entity_type, entity_id, "after")
SELECT id, 'create', 'user', id, to_jsonb(created) FROM created;
```

## Before every migration

Pause changes. Run **Backup now** in GitHub Actions and confirm both encrypted objects, the restore comparison and the Healthchecks success. In the Neon Console select the project and branch, open **Postgres database → Backup & Restore**, and take the one manual snapshot available on Free. If its slot is occupied, verify a recoverable off-provider copy before deliberately replacing the old snapshot. An empty project has no records to back up. Never skip these checks for a populated database. Apply migrations, verify grants, sign in and compare counts and totals before reopening. See [RESTORE](RESTORE.md) for rollback.

## Field changes

For example, to add an optional donor note, add a nullable text column and a length check to src/db/schema.ts. Add a bounded Zod field, update the form defaults and inputs, map the field on create and update and include it in the read model. Check audit snapshots, CSV visibility, seed data, totals and restore verification. Run `npm run db:generate -- --name=donor_note`. Inspect SQL and snapshots in drizzle, review grants for any new sensitive table and commit them together. Never edit an applied migration or use push on a persistent database. Migrate a disposable copy, run tests, lint, typecheck and build, then follow the ritual above and deploy compatible code.

For risky changes add a nullable replacement first. Backfill in small transactions and check counts, sums and nulls. Keep old and new fields synchronized until all deployed code reads the new one. Add required constraints after validation. Drop the old column in a later migration after the rollback window.

## Operations

Point any uptime check **only at /api/health**. Never ping /api/health/db, /sites, or any DB-backed page. Health probes do not require cookies. A periodic ping can consume Render hours. The register holds at most three pool connections per process, releases idle ones after 10 seconds and uses no session-level pooler state. Neon may suspend after five idle minutes. Use /admin/system for the database size and the [Neon dashboard](https://neon.com/docs/introduction/plans) for project usage, including the 100 CU-hours, 1 GB storage and 5 GB transfer allowances. A database-size reading excludes other branches.

Connection failures retry twice before commit with 500 ms and 1 s delays. A lost COMMIT acknowledgement can mean a write succeeded. Check receipts and audit events before submitting again. Export streams cannot restart after sending bytes. Stop the app and wait 15 seconds, then check with the direct owner connection.

```sql
SELECT count(*) FROM pg_stat_activity WHERE usename = 'app_runtime';
SELECT rolname, pg_has_role(oid, 'neon_superuser', 'MEMBER') AS elevated
FROM pg_roles WHERE rolname IN ('app_runtime','backup_reader');
```

Neon's pooler may retain backend connections after the app disconnects. Use the app pool and the Neon compute dashboard to distinguish pooler backends from clients.
