#!/usr/bin/env bash
# The caller provides a private work directory and an empty, disposable local DB.
set -euo pipefail
umask 077
: "${BACKUP_DATABASE_URL:?}" "${TEST_DATABASE_URL:?}" "${DUMP_FILE:?}"
[[ $TEST_DATABASE_URL == postgresql://postgres@127.0.0.1:*/restore_test ]] || exit 1
[[ $BACKUP_DATABASE_URL == postgresql://backup_reader:* && $BACKUP_DATABASE_URL != *-pooler.* ]] || exit 1
[[ $(pg_dump --version) == *" 18."* && $(pg_restore --version) == *" 18."* ]]
query="select (select count(*) from donors), (select count(*) from pledges),
 (select count(*) from payments), (select count(*) from audit_logs);"
psql_args=(-X -qAt -v ON_ERROR_STOP=1)
for database in "$BACKUP_DATABASE_URL" "$TEST_DATABASE_URL"; do
  [[ $(psql "${psql_args[@]}" -d "$database" -c 'show server_version_num') == 18???? ]]
done
# Hold a single source snapshot while counting and dumping, even during concurrent writes.
coproc SOURCE { psql "${psql_args[@]}" -d "$BACKUP_DATABASE_URL"; }
source_pid=$SOURCE_PID
printf '%s\n' 'begin isolation level repeatable read read only;' 'select pg_export_snapshot();' "$query" >&"${SOURCE[1]}"
read -r snapshot <&"${SOURCE[0]}"
read -r expected <&"${SOURCE[0]}"
snapshot="${snapshot%$'\r'}"
expected="${expected%$'\r'}"
[[ $expected =~ ^[0-9]+\|[0-9]+\|[0-9]+\|[0-9]+$ ]]
pg_dump --dbname="$BACKUP_DATABASE_URL" --snapshot="$snapshot" --format=custom \
  --no-owner --no-privileges --file="$DUMP_FILE"
printf '%s\n' 'commit;' '\q' >&"${SOURCE[1]}"
wait "$source_pid"
[[ $(wc -c < "$DUMP_FILE") -gt 10240 ]]
pg_restore --list "$DUMP_FILE" >/dev/null
pg_restore --exit-on-error --no-owner --no-privileges --single-transaction \
  --dbname="$TEST_DATABASE_URL" "$DUMP_FILE"
actual=$(psql "${psql_args[@]}" -d "$TEST_DATABASE_URL" -c "$query")
actual=$(printf '%s' "$actual" | tr -d '\\r')
[[ $expected == "$actual" ]] || { echo 'Restore counts differ' >&2; exit 1; }
echo 'Restore verified for all four tables.'
