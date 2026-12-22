#!/usr/bin/env bash
set -euo pipefail
umask 077
[[ -z ${CI:-} && -z ${GITHUB_ACTIONS:-} ]] || { echo 'Local use only' >&2; exit 1; }
: "${RESTORE_DATABASE_URL:?}" "${DATABASE_URL:?production URL required}" "${AGE_KEY_FILE:?}"
object=${1:?Usage: restore-drill.sh tigris:bucket/prefix/donations-YYYYMMDD-HHMMSSZ.dump.age}
[[ $object =~ ^(tigris|b2):[a-zA-Z0-9.-]+/(frequent|daily|monthly)/donations-[0-9]{8}-[0-9]{6}Z\.dump\.age$ ]]
# Local recovery credentials are independent of the workflow upload keys.
export RCLONE_CONFIG=/dev/null
case "$object" in
  tigris:*)
    : "${TIGRIS_ACCESS_KEY_ID:?}" "${TIGRIS_SECRET_ACCESS_KEY:?}"
    [[ ${TIGRIS_ENDPOINT:?} == https://t3.storage.dev ]] || { echo 'Unexpected Tigris endpoint' >&2; exit 1; }
    export RCLONE_CONFIG_TIGRIS_FORCE_PATH_STYLE=false
    export RCLONE_CONFIG_TIGRIS_TYPE=s3 RCLONE_CONFIG_TIGRIS_PROVIDER=Other
    export RCLONE_CONFIG_TIGRIS_ENDPOINT="$TIGRIS_ENDPOINT" RCLONE_CONFIG_TIGRIS_REGION=auto
    export RCLONE_CONFIG_TIGRIS_ACCESS_KEY_ID="$TIGRIS_ACCESS_KEY_ID"
    export RCLONE_CONFIG_TIGRIS_SECRET_ACCESS_KEY="$TIGRIS_SECRET_ACCESS_KEY"
    ;;
  b2:*)
    : "${B2_KEY_ID:?}" "${B2_APPLICATION_KEY:?}"
    [[ ${B2_ENDPOINT:?} =~ ^https://s3\.([a-z0-9-]+)\.backblazeb2\.com$ ]] || exit 1
    export RCLONE_CONFIG_B2_TYPE=s3 RCLONE_CONFIG_B2_PROVIDER=Other
    export RCLONE_CONFIG_B2_ENDPOINT="$B2_ENDPOINT" RCLONE_CONFIG_B2_REGION="${BASH_REMATCH[1]}"
    export RCLONE_CONFIG_B2_ACCESS_KEY_ID="$B2_KEY_ID" RCLONE_CONFIG_B2_SECRET_ACCESS_KEY="$B2_APPLICATION_KEY"
    ;;
esac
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
