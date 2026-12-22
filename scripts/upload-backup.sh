#!/usr/bin/env bash
set -euo pipefail
file=${1:?}
name=$(basename "$file")
[[ $name =~ ^donations-[0-9]{8}-[0-9]{6}Z\.dump\.age$ && -s $file ]]
export RCLONE_CONFIG=/dev/null
prefixes=(frequent)
case "${SCHEDULE:-}" in
  '15 0 1 * *') prefixes+=(daily monthly) ;;
  '15 0 2-31 * *') prefixes+=(daily) ;;
esac
failed=0
provider=${2:?Specify tigris or b2}
check_values() {
  local key value
  for key in "$@"; do
    value=${!key:-}
    if [[ -z $value || $value == *[[:space:]]* || $value == *\"* || $value == *\'* ]]; then
      echo "::error::Check $key for a missing value, whitespace or quotes." >&2
      exit 1
    fi
  done
}

flags=(--no-check-dest --s3-no-check-bucket)
case "$provider" in
  tigris)
    check_values TIGRIS_ENDPOINT TIGRIS_BUCKET TIGRIS_ACCESS_KEY_ID TIGRIS_SECRET_ACCESS_KEY
    [[ $TIGRIS_ENDPOINT == https://t3.storage.dev ]] || { echo 'Unexpected Tigris endpoint' >&2; exit 1; }
    export RCLONE_CONFIG_TIGRIS_TYPE=s3 RCLONE_CONFIG_TIGRIS_PROVIDER=Other
    export RCLONE_CONFIG_TIGRIS_ACCESS_KEY_ID="$TIGRIS_ACCESS_KEY_ID" RCLONE_CONFIG_TIGRIS_SECRET_ACCESS_KEY="$TIGRIS_SECRET_ACCESS_KEY"
    export RCLONE_CONFIG_TIGRIS_ENDPOINT="$TIGRIS_ENDPOINT" RCLONE_CONFIG_TIGRIS_REGION=auto
    export RCLONE_CONFIG_TIGRIS_FORCE_PATH_STYLE=false
    bucket=$TIGRIS_BUCKET
    ;;
  b2)
    check_values B2_KEY_ID B2_APPLICATION_KEY B2_BUCKET
    export RCLONE_CONFIG_B2_TYPE=s3 RCLONE_CONFIG_B2_PROVIDER=Other
    export RCLONE_CONFIG_B2_ACCESS_KEY_ID="$B2_KEY_ID" RCLONE_CONFIG_B2_SECRET_ACCESS_KEY="$B2_APPLICATION_KEY"
    # Discover the account's region without listing buckets.
    endpoint=$(curl -fsS --max-time 30 --retry 2 -u "$B2_KEY_ID:$B2_APPLICATION_KEY" \
      https://api.backblazeb2.com/b2api/v4/b2_authorize_account | jq -er '.apiInfo.storageApi.s3ApiUrl')
    [[ $endpoint =~ ^https://s3\.([a-z0-9-]+)\.backblazeb2\.com$ ]]
    export RCLONE_CONFIG_B2_ENDPOINT="$endpoint" RCLONE_CONFIG_B2_REGION="${BASH_REMATCH[1]}"
    flags+=(--s3-no-head --s3-no-head-object)
    bucket=$B2_BUCKET
    ;;
  *) exit 1 ;;
esac

for prefix in "${prefixes[@]}"; do
  if rclone copyto "$file" "$provider:$bucket/$prefix/$name" "${flags[@]}"; then
    echo "$provider uploaded $prefix/$name"
  else
    echo "::error::$provider upload failed for $prefix/" >&2
    failed=1
  fi
done
exit "$failed"
