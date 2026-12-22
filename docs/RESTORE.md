# Recovery runbook

## Assumptions and local drill

Use age 1.4.0 or newer for recovery. Check with `age --version`. Older clients such as Ubuntu 24.04's age 1.1.1 cannot open post-quantum backups without a separate plugin.

Use a trusted encrypted workstation with Bash, Python 3, PostgreSQL 18 client tools, age and rclone. Never decrypt in CI. Test in a new disposable Neon project that has an empty database, using the owner. A local restore may be safer if the data cannot leave its jurisdiction. The source and destination must have distinct endpoint hostnames. The guard cannot identify every DNS alias. Double-check project IDs and hosts before running anything.

Use separate **read-only** download keys in a private shell. The drill configures rclone through environment variables only and ignores saved remotes. Export the variables for your chosen source.

- For Tigris set `TIGRIS_ENDPOINT=https://t3.storage.dev`, `TIGRIS_ACCESS_KEY_ID`, `TIGRIS_SECRET_ACCESS_KEY` and `TIGRIS_BUCKET`. The script uses S3 provider `Other` and region `auto`.
- For Backblaze set `B2_ENDPOINT` to the bucket’s HTTPS S3 endpoint without a trailing slash, plus `B2_KEY_ID`, `B2_APPLICATION_KEY` and `B2_BUCKET`. The script derives the region from the endpoint. This local endpoint variable is unnecessary in GitHub Actions.

Set DATABASE_URL to the production pooled URL, RESTORE_DATABASE_URL to the new direct owner URL and AGE_KEY_FILE to the matching private identity path. Use sslmode=verify-full on both and no query options beyond sslmode and channel_binding. Provide a trusted SSL root for libpq, e.g. PGSSLROOTCERT=system. Use a private shell without history or tracing. For a lost source use the original host in the production guard URL with placeholder credentials.

```sh
# Choose one source and replace the timestamp with the actual filename.
bash scripts/restore-drill.sh "tigris:$TIGRIS_BUCKET/frequent/donations-YYYYMMDD-HHMMSSZ.dump.age"
# Or use Backblaze B2
# bash scripts/restore-drill.sh "b2:$B2_BUCKET/frequent/donations-YYYYMMDD-HHMMSSZ.dump.age"
psql -X -v ON_ERROR_STOP=1 -d "$DATABASE_URL" -f scripts/verify-restore.sql
```

The script refuses CI, production endpoints and populated targets. It downloads and authenticates the ciphertext, restores in one transaction and prints counts, integer paise totals and latest active payment date. Compare to the source at backup time, allowing for later transactions. Check sample receipts, void reasons, pledge revisions and audit timestamps. Keep the verification record without personal data. Restrict and retire the disposable project after testing.

## A. Bad change within the history window

1. Stop writes and record the affected receipt numbers, audit timestamps and last good UTC time. Preserve the current data. Restoring a whole branch also rewinds valid changes, passwords, roles, audit entries and sessions. Use a separate branch for investigation when possible. [Neon Free](https://neon.com/docs/introduction/plans) covers up to six hours and 1 GB of changes. Confirm the required point exists.
2. In the [Neon Console](https://neon.com/docs/postgres/backup-restore/branch-restore), select the project and target branch. Open **Postgres database → Backup & Restore → Restore from history**. Choose **From history**, select a time immediately before the mistake or an LSN, use Time Travel Assist to check the rows, then select **Next**. Confirm the branch, time zone and preserved branch details. Click **Restore** once.
3. As an alternative to step 2, authenticate the [Neon CLI](https://neon.com/docs/cli/branches) and use Bash. Substitute the real project ID, branch, unique preserved name and UTC timestamp. Quote the caret expression.

```sh
neon auth
neon branches list --project-id "$PROJECT_ID"
neon branches restore main '^self@YYYY-MM-DDTHH:MM:SS.000Z' --project-id "$PROJECT_ID" --preserve-under-name main_before_recovery_YYYYMMDD_HHMM
```

4. Keep the preserved branch private. Run the cutover checks below. If history is unavailable, use B.

## B. A bad change discovered later

Stop writes. Record the last good moment, preserve current evidence, and choose the newest **clean** encrypted dump before it. Search frequent/, daily/ and monthly/. Create a new Postgres 18 Neon project in the appropriate region. Run the local drill above against that empty project. If it fails, start again with a fresh empty database and another verified copy. Do not restore over the live database.

As the new owner, run [roles.sql](../drizzle/roles.sql) with fresh role passwords. The archive deliberately omits ownership, role passwords and grants. Run [apply-grants.sql](../scripts/apply-grants.sql) with the owner, then use the matching code revision and apply any required migrations to the restored copy per [DB.md](DB.md). The app must use the new pooled app_runtime URL. Replace DATABASE_URL in Render's environment and restart only after the following checks. Update the local direct owner URL and GitHub BACKUP_DATABASE_URL too.

## C. The entire Neon project is lost

Start from the latest verified **B2** object, using the independent download key and the dated offline identity. If necessary use the matching Tigris object or a previous good dump. Follow B from new-project creation. Recover credentials from the offline inventory, review compromise scope and rotate provider keys. Compare totals against retained reports and physical receipts.

## Cutover for all scenarios

1. Using the owner on the recovered database, run `DELETE FROM sessions;` before any traffic. Reconcile account deactivations, password resets and role changes made after the recovery point. Disable suspicious accounts. Reset affected credentials. Verify grants, migrations and role memberships.
2. Compare [verify-restore.sql](../scripts/verify-restore.sql) with the preserved data and receipts. Re-enter missing payments from paper books in date order. Check each existing receipt number, donor, category, amount, payment mode and date before entry. Preserve the original receipt number. Do not duplicate payments or revive voids. Reconcile legitimate later edits and voids with a second family member. Document any unresolved discrepancy.
3. Test admin and staff login, /api/health/db, totals, a receipt and the audit log. Reopen writes only after reconciliation. Run **Backup now** on the recovered database and verify both copies. Retain the old branch until the recovery is signed off.
