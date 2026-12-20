# Security and verification

## Before connecting a real database

The previous demo seed committed a shared staff password in 4564039. Treat that credential as public. Disable the legacy account immediately anywhere the old code was used. Reset it before reactivation and rotate any reused credential. Migration 0002 ends old sessions, deactivates the staff-role account named staff and requires password changes for existing users. Git history has been preserved. Check for any renamed demo account too.

Follow [DB.md](docs/DB.md) before running migrations. At the time of the read-only Neon checks the project reported PostgreSQL 18.7 and neither app_runtime nor backup_reader existed. The previous runtime URL will fail startup validation. Set up the roles and the new pooled URL before starting this version. No live migrations, live backup runs, storage uploads or deployment were performed.

## Session model

A successful sign-in generates a new 32-byte cryptographically random base64url token. Only its SHA-256 digest is stored alongside the user, issue time, last activity, fixed deadline, revocation time and bounded IP and user-agent metadata. A forwarded address is advisory only. No JWT or refresh token is used. The host-only cookie is sid in development or __Host-sid in production. It is HttpOnly, SameSite=Lax, Path=/ and Secure in production. It has no persistence attributes. Browser session restoration may retain a session cookie across restarts. Use **Log out** on shared devices.

getSession reads the active user and the session together on each authenticated request. React deduplication is confined to rendering a single request. Both expiry boundaries are exclusive. A conditional update advances last activity at most once per minute. Expired cookies on pages are cleared via /api/session/expired because [Server Components cannot set cookies](https://nextjs.org/docs/app/api-reference/functions/cookies). A client must accept the clearing Set-Cookie response. An HTTP client that forces the same invalid Cookie header on every redirect can loop. API and action denials use Next.js authInterrupts. Re-test these experimental 401/403 responses on framework upgrades.

Logout deletes the session. A password change keeps the current session and revokes the others. Resets, role changes and deactivation revoke all target sessions. Administrators cannot disable, demote or reset themselves through user administration. Temporary credentials permit password replacement and logout only. Login cleanup removes sessions expired or revoked over seven days ago and attempt state older than 30 days.

Passwords use [Argon2id](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) with 19 MiB, two passes and one lane. Unknown usernames trigger dummy verification. A locked database row per normalized username tracks recent failures. Five within 15 minutes lock the name for 15 minutes. Further attempts do not prolong the lock. Valid credentials reset failures after the lock elapses. Authentication failures return the same message. Passwords require 10 characters, differ from the username and exclude an embedded common list. The first 1,000 entries came from [SecLists](https://github.com/danielmiessler/SecLists/blob/master/Passwords/Common-Credentials/10k-most-common.txt), with additional predictable sequences. See the [license](src/lib/auth/SecLists-LICENSE.txt).

## Configuration and privileges

| Variable | Where it belongs |
| --- | --- |
| DATABASE_URL | App only. Verified TLS and pooled Neon app_runtime URL. Also used locally as the production endpoint guard in a restore drill. |
| SESSION_IDLE_MINUTES | App. Set 120 for the sliding inactivity limit. |
| SESSION_ABSOLUTE_HOURS | App. Set 24 for the fixed lifetime. |
| DATABASE_URL_UNPOOLED | Local owner tools only. Direct, never pooled. |
| SEED_ALLOWED_HOST | Exact direct development hostname. Never allow-list production. |
| SEED_ADMIN_USERNAME, SEED_ADMIN_PASSWORD | Local test seeding only. Use a fresh temporary credential. |
| RESTORE_DATABASE_URL, AGE_KEY_FILE | Local recovery shell only. See [RESTORE.md](docs/RESTORE.md). |

GitHub Actions has its own [ten secrets](docs/BACKUP.md). No browser-exposed environment variable contains credentials. Use a supported Node release in the package engine range. Keep secret files, identity keys and plaintext dumps outside the checkout. A startup validation failure reports the field names.

| Capability | Staff | Admin |
| --- | --- | --- |
| Read register and receipts, change own password | Yes | Yes |
| Donor, pledge and payment write permissions | Yes | Yes |
| Create or edit sites and categories, soft-delete, void | No | Yes |
| User administration, audit, export, system and DB health | No | Yes |

src/lib/permissions.ts denies unknown roles and operations. Server entry points call requireUser with a permission. Public exceptions are the static landing page, login, process health and clearing an invalid cookie. Internal transaction helpers share the authorized caller's transaction. Proxy creates dynamic-page CSP nonces and forwards route context. Parent relationships and deletion state are checked in PostgreSQL. Cross-origin action protection uses [Next.js Server Actions](https://nextjs.org/docs/app/guides/data-security) and SameSite cookies. There is no business-data mutation Route Handler. GET export records its access before streaming a single UTF-8 CSV with entity labels, integer paise, archived rows, void status, quoting and formula neutralization. Keep downloaded files private.

app_runtime may select, insert and update business records. It can only insert and select audit events. Only sessions and login_attempts permit DELETE. backup_reader can read tables and sequences, including migration metadata. The owner handles schema changes and manual recovery. Changes and their audit entries share a transaction. Account snapshots omit password hashes. Unknown sign-ins use a null actor and entity ID 0. Export uses entity ID 0. Before and after records may contain personal data, so protect audit access and backup keys accordingly.

## Assumptions and limitations

- The family shares access across sites. No per-site role assignment or new payment editing screen was introduced. Existing payment correction workflows are unchanged. Audit dates are calendar days in India.
- Dynamic pages enforce a fresh script nonce. [Next.js cannot apply request nonces to static HTML](https://nextjs.org/docs/app/guides/content-security-policy), so the public static landing page allows inline boot scripts. Inline styles remain enabled for the existing UI. CSP is enforced, including frame-ancestors 'none'. The initial request to a sleeping Render service can still take time before any JavaScript runs.
- The login identifier accepts letters, digits, dots, underscores and hyphens, up to 64 characters. Password input is bounded at 256 UTF-16 units. Check legacy names before cutover. There is no IP limit or 2FA. Username lockout can be used to delay legitimate access. Unbounded distinct usernames can still consume resources. Monitor the audit log.
- Money uses integer paise. Unsafe aggregate sums fail explicitly to avoid silent rounding. A failed write around COMMIT can be ambiguous. Inspect audit and receipt numbers before retrying.
- The old Drizzle Kit development dependency pulled in vulnerable esbuild versions. A scoped npm override updates esbuild for @esbuild-kit/core-utils. Recheck the override on Drizzle upgrades. Next 16.5.3 matched npm latest during verification.
- The complete [backup and recovery runbooks](docs/BACKUP.md) require independent key custody and a manual off-provider restore check. Scheduled backups can be delayed. A test restore cannot detect every bad edit.

## Proof on 20 December 2026

Local production build using Node 22.18, Chrome and isolated TLS PostgreSQL 18 databases. Only synthetic seed data was mutated. Lint, typecheck and build passed after each section. Vitest passed 60 tests, including expiry boundaries, lockout, role permissions, password rules, environment validation, retry safety, CSV, integer money, paid, balance and status.

| # | Result | Evidence |
| --- | --- | --- |
| 1 | Pass | Chrome signed in, changed the temporary admin password and opened /sites. Closed and reopened the same persistent browser profile. /sites landed on /login. |
| 2 | Pass | With idle set to 1 minute, curl reached /sites initially and /login after over 60 seconds. A separate session with the database deadline shortened to three seconds reached /login after four seconds. Unit tests cover exact boundaries. |
| 3 | Pass | Saved the cookie, submitted logout and replayed with curl's cookie jar. The final URL was /login. |
| 4 | Pass | Deactivated staff in a separate admin browser context. The next staff request landed on /login with zero cookies. |
| 5 | Pass | Chrome reported __Host-sid, path /, httpOnly true, secure true, sameSite Lax, expires -1. |
| 6 | Pass | A curl POST to createSiteAction returned 401 without a session and 403 as staff. The matching site count stayed zero. Staff export and DB health returned 403. |
| 7 | Pass | Posting pledge 2 under category 1 created zero matching payments. A payment from another pledge remained unvoided. A site 2 delete through site 1 failed. The valid drawer and revision succeeded, with pledge and revision audit entries. |
| 8 | Pass | Six bad passwords yielded six login_failure events and one lockout. The lock duration was 900 seconds. A correct password during the lock also failed. |
| 9 | Pass | Donor update accepted SQL-like text, a script tag and a formula string. HTML contained escaped tags, CSV prefixed the formula with an apostrophe and marked a test payment VOIDED. All five entity groups were present. |
| 10 | Pass locally | Owner observed one runtime connection then zero after 15 idle seconds. /api/health left the count at zero. Ubuntu WSL production Next received SIGTERM with one active pool connection, logged “Donation database pool closed” and left zero connections. Windows SIGINT logged the same closure. |
| 11 | Partial | Local app_runtime got “permission denied for table payments” on DELETE and “permission denied for table audit_logs” on UPDATE and DELETE. Both SQL roles had rolsuper false. Neon membership remains unverified until the roles exist. Run the membership query in [roles.sql](drizzle/roles.sql). |
| 12 | Pass | Migrated an empty database through 0003. Revoked SELECT on sites, reran db:migrate and read two sites as app_runtime. Wrong-host and production seeds both exited 1. db:generate found no further schema changes. |
| 13 | Partial | curl -I /login returned private no-store, nonce CSP, frame denial, HSTS 31536000, nosniff, strict-origin-when-cross-origin and restrictive permissions. No powered-by header. npm audit reported zero findings. Gitleaks 8.30.1 found no matches across all refs. Current local DB credentials and seed password had no exact matches. Manual inspection found the historical demo password, so a secret-free history cannot be certified. |
| 14 | Pass locally | actionlint 1.7.12 and Bash syntax checks passed. The post-void 48,103-byte custom dump restored with 40 donors, 45 pledges, 61 payments and 30 audit entries. Both sides showed 783,500,000 pledged and 453,015,000 received in paise, latest payment 2026-11-26. A separate age round trip through an rclone local alias succeeded. The production-URL guard exited 1. No real workflow secrets were used. |

The static page issued one wake request. Delaying a login by four seconds showed the slow-start message and two immediate form submissions sent a single POST. Admin users, system and filtered audit pages rendered in Chrome.

### Repeatable privilege probes

Use a separate app_runtime connection for the first three statements. They must all fail with insufficient privilege even though they match zero rows. Run the last query as owner after 15 seconds with other clients closed. See [DB.md](docs/DB.md) for the Neon membership check and pooler caveat.

```sql
DELETE FROM payments WHERE false;
UPDATE audit_logs SET action = 'probe' WHERE false;
DELETE FROM audit_logs WHERE false;
SELECT count(*) FROM pg_stat_activity WHERE usename = 'app_runtime';
```
