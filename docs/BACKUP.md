# Encrypted backups

## Assumptions and limits

The repository's default branch is trusted. Review changes to scripts and Actions before merging. A hosted Ubuntu runner runs at 00:15, 06:15, 12:15 and 18:15 UTC. Scheduled jobs may start late or be skipped. Manual dispatch only writes frequent/. Run manually after setup and monitor the first midnight and first-of-month runs. No app process, local Render storage, cron service or database keepalive is involved.

The source reported PostgreSQL 18.7. The job installs client 18, starts postgres:18 and checks both servers and tools. Before a database major upgrade update all pins and rehearse. A direct reader connection holds a snapshot for pg_dump and the four source counts. Dumps must exceed 10 KiB, pass pg_restore --list and restore into a disposable service with matching donors, pledges, payments and audit_logs counts. This catches broken dumps, not bad source edits. The runner only uploads age ciphertext. No CI artifacts or repository secrets contain a private age key.

**Free-tier risk.** Four full dumps per day can exceed [Neon's 5 GB monthly transfer](https://neon.com/pricing) well before 1 GB of storage. At 120 runs a month the budget averages about 42 MB of source traffic per run before app use. Measure actual transfer, including protocol overhead. Each bucket holds about 72 copies plus manual runs, hidden versions and retention delays. Monitor [Tigris](https://www.tigrisdata.com/pricing/), [B2](https://www.backblaze.com/cloud-storage/pricing), GitHub Actions minutes and Neon usage. Set provider alerts and review actual bills. Free quotas cannot guarantee this schedule indefinitely.

## One-time setup

Use [age 1.4.0](https://github.com/FiloSottile/age/releases/tag/v1.4.0) or newer locally. The runner verifies the SHA-256 checksum of the pinned Linux release before using it. When updating, change both the release URL and checksum. If an older run reports a missing age-plugin-pq, start a new workflow on the updated branch and keep the existing key pair.

1. Use [DB.md](DB.md) for roles. Use the direct Neon connection for backup_reader. Check SELECT on public and drizzle, including both schemas' sequences. Use a PostgreSQL URL beginning with `postgresql://backup_reader:`, a URL-encoded password, no -pooler suffix and sslmode=verify-full. Avoid non-app schemas that the reader cannot dump.
2. Install [age](https://github.com/FiloSottile/age) locally. In a private directory outside the checkout run `age-keygen -o donations.key` then `age-keygen -y donations.key`. Store the identity file in two secure offline locations, with one accessible to a trusted recovery contact. Keep a dated record of the recipient. Only the age1… recipient goes into GitHub.
3. Create a private Tigris bucket. Restrict the workflow key to this bucket and allow uploads and object metadata checks. Keep a separate read-only key for recovery. The workflow uses rclone with S3 provider `Other`, region `auto` and the [Tigris endpoint](https://www.tigrisdata.com/features/) `https://t3.storage.dev`. It reads credentials from environment variables only. Secure the two provider accounts independently and enable MFA.
4. Create a separate private B2 bucket. Create a **write-only** application key scoped to this bucket. Do not grant read, list or delete for the job. Record keyID and applicationKey immediately. The script discovers the S3 endpoint through [b2_authorize_account](https://www.backblaze.com/apidocs/b2-authorize-account) and skips destination probing and HEAD requests. Upload success alone cannot prove later readability. Use a separate read key for drills.
5. Configure Tigris lifecycle expiration rules and [B2 lifecycle rules](https://www.backblaze.com/docs/cloud-storage-lifecycle-rules) for each prefix below. B2 hides the current object first. Set deletion of hidden versions after one further day. Review overlapping default rules and cancel abandoned multipart uploads. The workflow never deletes bucket objects.
6. In Healthchecks.io create a check with cron `15 0,6,12,18 * * *`, UTC and a 60-minute grace period. Configure and test alerts. Save the base ping URL without a suffix. The workflow sends /start, a base success ping or /fail. Missed runs, including a runner that never starts, rely on the schedule alarm.
7. Open **GitHub → repository → Settings → Secrets and variables → Actions → New repository secret**. Add exactly these ten values. Keep them out of local app env files.

| Prefix | Tigris expiry | B2 hide | Copies |
| --- | ---: | ---: | --- |
| frequent/ | 7 days | 7 days | Each run |
| daily/ | 30 days | 30 days | 00:15 UTC |
| monthly/ | 400 days | 400 days | 00:15 UTC on day 1 |

| Secret | Value |
| --- | --- |
| BACKUP_DATABASE_URL | Direct backup_reader URI from step 1 |
| AGE_PUBLIC_KEY | Public recipient from step 2 |
| TIGRIS_ENDPOINT | `https://t3.storage.dev` (no trailing slash) |
| TIGRIS_ACCESS_KEY_ID | Bucket-scoped Tigris access key ID |
| TIGRIS_SECRET_ACCESS_KEY | Matching Tigris secret access key |
| TIGRIS_BUCKET | Tigris bucket name alone |
| B2_KEY_ID | Bucket-scoped B2 application key ID |
| B2_APPLICATION_KEY | Matching B2 application key |
| B2_BUCKET | B2 bucket name alone |
| HC_PING_URL | Private base ping URL |

## Acceptance and rotation

When the workflow is on the default branch select **Actions → Backup now → Run workflow**. Confirm success in Healthchecks and both buckets. Select the same UTC filename in each, download and compare ciphertext hashes, then complete the [local restore drill](RESTORE.md). Repeat quarterly and after credential changes. A failure can leave a valid object in one bucket. Investigate and rerun after fixing the cause.

Issue replacement provider keys before revoking old ones. Update secrets together, run manually and confirm both destinations, then revoke old keys. For reader rotation pause scheduled runs, change the SQL role password and replace the direct URI. For age rotation generate a new identity offline, store the new public recipient, verify a fresh decryption and retain old identities until every corresponding object and version has expired. A compromised old private key can expose old copies. Rotate Healthchecks URLs if exposed.
