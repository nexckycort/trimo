#!/usr/bin/env bash
# Records an `eas update --json` result in Nexo: one ota_update release per platform.
# updateId is what Updates.updateId reports on the device, so Nexo can match adoption to the update.
# Runs from apps/mobile after `eas update --json > "$RUNNER_TEMP/update.json"` (mobile-release.yml).
# Env: NEXO_URL, NEXO_SECRET_KEY (prod secret key), MOBILE_VERSION (the mobile/vM.N.O being published).
# The workflow step has continue-on-error: Nexo being down must not fail a published OTA.
set -euo pipefail

file="${1:-$RUNNER_TEMP/update.json}"
release="mobile/v${MOBILE_VERSION:?MOBILE_VERSION}"
if [ -z "${NEXO_URL:-}" ] || [ -z "${NEXO_SECRET_KEY:-}" ]; then
  echo "::warning::NEXO_URL or NEXO_SECRET_KEY is not set: the OTA is not recorded in Nexo"
  exit 0
fi
# The version stores and devices see (Constants.expoConfig.version).
version=$(sed -nE "s/^  version: '([0-9]+\.[0-9]+\.[0-9]+)',$/\1/p" app.config.ts)

# --environment can print the loaded variables before the JSON.
sed -n '/^\[/,$p' "$file" | jq -c '.[]' | while read -r update; do
  jq -n --argjson u "$update" --arg version "$version" --arg release "$release" '{
    kind: "ota_update",
    status: "success",
    externalId: $u.id,
    updateId: $u.id,
    platform: $u.platform,
    runtimeVersion: $u.runtimeVersion,
    channel: "production",
    branch: $u.branch,
    commitSha: $u.gitCommitHash,
    title: $release,
    version: (if $version == "" then null else $version end),
    url: "https://expo.dev/accounts/vornway/projects/trimo/updates/\($u.group)",
    metadata: { group: $u.group, release: $release }
  }' | curl -fsS -X POST "$NEXO_URL/v1/releases" \
    -H "x-nexo-key: $NEXO_SECRET_KEY" \
    -H 'content-type: application/json' \
    --data-binary @- > /dev/null
  jq -r '"- Nexo: recorded the " + .platform + " update " + .id' <<< "$update"
done
