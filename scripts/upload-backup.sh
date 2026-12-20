#!/usr/bin/env bash
set -euo pipefail
: "${TIGRIS_ENDPOINT:?}" "${TIGRIS_BUCKET:?}" "${B2_BUCKET:?}" "${B2_KEY_ID:?}" "${B2_APPLICATION_KEY:?}"
: "${TIGRIS_ACCESS_KEY_ID:?}" "${TIGRIS_SECRET_ACCESS_KEY:?}"
[[ $TIGRIS_ENDPOINT == https://t3.storage.dev ]] || { echo 'Unexpected Tigris endpoint' >&2; exit 1; }
file=${1:?}
name=$(basename "$file")
[[ $name =~ ^donations-[0-9]{8}-[0-9]{6}Z\.dump\.age$ && -s $file ]]
export RCLONE_CONFIG=/dev/null
export RCLONE_CONFIG_TIGRIS_TYPE=s3 RCLONE_CONFIG_TIGRIS_PROVIDER=Other
export RCLONE_CONFIG_TIGRIS_ACCESS_KEY_ID="$TIGRIS_ACCESS_KEY_ID" RCLONE_CONFIG_TIGRIS_SECRET_ACCESS_KEY="$TIGRIS_SECRET_ACCESS_KEY"
export RCLONE_CONFIG_TIGRIS_ENDPOINT="$TIGRIS_ENDPOINT" RCLONE_CONFIG_TIGRIS_REGION=auto
export RCLONE_CONFIG_B2_TYPE=s3 RCLONE_CONFIG_B2_PROVIDER=Other
export RCLONE_CONFIG_B2_ACCESS_KEY_ID="$B2_KEY_ID" RCLONE_CONFIG_B2_SECRET_ACCESS_KEY="$B2_APPLICATION_KEY"
prefixes=(frequent)
case "${SCHEDULE:-}" in
  '15 0 1 * *') prefixes+=(daily monthly) ;;
  '15 0 2-31 * *') prefixes+=(daily) ;;
esac
failed=0
for prefix in "${prefixes[@]}"; do
  rclone copyto "$file" "tigris:$TIGRIS_BUCKET/$prefix/$name" --no-check-dest --s3-no-check-bucket || failed=1
done
# Discover the account's region without listing buckets or persisting the authorization response.
endpoint=$(curl -fsS --max-time 30 --retry 2 -u "$B2_KEY_ID:$B2_APPLICATION_KEY" \
  https://api.backblazeb2.com/b2api/v4/b2_authorize_account | jq -er '.apiInfo.storageApi.s3ApiUrl')
[[ $endpoint =~ ^https://s3\.([a-z0-9-]+)\.backblazeb2\.com$ ]]
export RCLONE_CONFIG_B2_ENDPOINT="$endpoint" RCLONE_CONFIG_B2_REGION="${BASH_REMATCH[1]}"
for prefix in "${prefixes[@]}"; do
  rclone copyto "$file" "b2:$B2_BUCKET/$prefix/$name" --no-check-dest --s3-no-check-bucket \
    --s3-no-head --s3-no-head-object || failed=1
done
exit "$failed"
