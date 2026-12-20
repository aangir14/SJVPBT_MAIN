#!/usr/bin/env bash
set -euo pipefail
umask 077
[[ -z ${CI:-} && -z ${GITHUB_ACTIONS:-} ]] || { echo 'Local use only' >&2; exit 1; }
: "${RESTORE_DATABASE_URL:?}" "${DATABASE_URL:?production URL required}" "${AGE_KEY_FILE:?}"
object=${1:?Usage: restore-drill.sh remote:bucket/prefix/donations-YYYYMMDD-HHMMSSZ.dump.age}
[[ $object =~ ^[a-zA-Z0-9_-]+:[a-zA-Z0-9.-]+/(frequent|daily|monthly)/donations-[0-9]{8}-[0-9]{6}Z\.dump\.age$ ]]
# Compare the direct and pooled names even when the role, password and parameters differ.
python3 - <<'PY'
import os, re, urllib.parse
def endpoint(name):
    url = urllib.parse.urlsplit(os.environ[name])
    if url.scheme not in ("postgresql", "postgres") or not url.hostname:
        raise SystemExit("Invalid database URL")
    if not re.fullmatch(r"[a-z0-9.-]+", url.hostname) or not re.fullmatch(r"/[a-zA-Z0-9_-]+",url.path):
        raise SystemExit("Use a single standard endpoint and database name")
    query = urllib.parse.parse_qs(url.query,keep_blank_values=True)
    if set(query) - {"sslmode","channel_binding"} or query.get("sslmode") != ["verify-full"]:
        raise SystemExit("Require sslmode=verify-full and no endpoint overrides")
    return url.hostname.rstrip(".").replace("-pooler.",".")
target = endpoint("RESTORE_DATABASE_URL")
if target == endpoint("DATABASE_URL") or (os.getenv("DATABASE_URL_UNPOOLED") and target == endpoint("DATABASE_URL_UNPOOLED")):
    raise SystemExit("Refusing to restore to production")
PY
empty=$(psql -XAt -v ON_ERROR_STOP=1 -d "$RESTORE_DATABASE_URL" -c \
  "select not exists (select from pg_tables where schemaname not in ('pg_catalog','information_schema'))")
[[ $empty == t ]] || { echo 'Target must be an empty disposable database' >&2; exit 1; }
dir=$(mktemp -d)
trap 'rm -f -- "$dir/file.age" "$dir/file.dump"; rmdir -- "$dir"' EXIT
rclone copyto "$object" "$dir/file.age"
age -d -i "$AGE_KEY_FILE" -o "$dir/file.dump" "$dir/file.age"
pg_restore --exit-on-error --single-transaction --no-owner --no-privileges -d "$RESTORE_DATABASE_URL" "$dir/file.dump"
psql -X -v ON_ERROR_STOP=1 -d "$RESTORE_DATABASE_URL" -f "$(dirname "$0")/verify-restore.sql"
