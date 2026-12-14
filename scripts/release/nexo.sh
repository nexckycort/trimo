#!/usr/bin/env bash
# Records Trimo's releases in Nexo (POST /v1/releases) from mobile-release.yml. Runs from apps/mobile.
#
#   nexo.sh ota [update.json]                         one ota_update per platform of an `eas update --json` result
#   nexo.sh build <android|ios> <outcome> [code]      a local EAS build (they never reach EAS, so no webhook fires)
#   nexo.sh submission <android|ios> <outcome> [code] the upload to Play or TestFlight
#
# <outcome> is a GitHub step outcome (success, failure, cancelled); skipped records nothing.
# Env: NEXO_URL, NEXO_SECRET_KEY (prod secret key), MOBILE_VERSION (the mobile/vM.N.O being released),
# FINGERPRINT (the platform's native fingerprint, which is its runtimeVersion) and GitHub's default variables.
# The calling steps are continue-on-error: Nexo being down must not fail a release.
set -euo pipefail

if [ -z "${NEXO_URL:-}" ] || [ -z "${NEXO_SECRET_KEY:-}" ]; then
  echo "::warning::NEXO_URL or NEXO_SECRET_KEY is not set: nothing is recorded in Nexo"
  exit 0
fi

release="mobile/v${MOBILE_VERSION:?MOBILE_VERSION}"
# The version stores and devices see (Constants.expoConfig.version).
version=$(sed -nE "s/^  version: '([0-9]+\.[0-9]+\.[0-9]+)',$/\1/p" app.config.ts)
run_url="${GITHUB_SERVER_URL:-https://github.com}/${GITHUB_REPOSITORY:-nexckycort/trimo}/actions/runs/${GITHUB_RUN_ID:-0}"

post() {
  curl -fsS -X POST "$NEXO_URL/v1/releases" \
    -H "x-nexo-key: $NEXO_SECRET_KEY" \
    -H 'content-type: application/json' \
    --data-binary @- > /dev/null
}

status_of() {
  case "$1" in
    success) echo success ;;
    failure) echo failure ;;
    cancelled) echo canceled ;;
    *) echo "" ;;
  esac
}

# Fields every build and submission shares.
native() {
  local kind="$1" platform="$2" status="$3" code="$4" title="$5" store="${6:-}"
  jq -n \
    --arg kind "$kind" --arg platform "$platform" --arg status "$status" --arg code "$code" \
    --arg title "$title" --arg store "$store" --arg version "$version" --arg release "$release" \
    --arg runtime "${FINGERPRINT:-}" --arg sha "${GITHUB_SHA:-}" --arg url "$run_url" --arg run "${GITHUB_RUN_ID:-0}" '{
      kind: $kind,
      status: $status,
      externalId: "github:\($run):\($kind):\($platform)",
      platform: $platform,
      channel: "production",
      branch: "main",
      title: $title,
      url: $url,
      version: (if $version == "" then null else $version end),
      buildNumber: (if $code == "" then null else $code end),
      runtimeVersion: (if $runtime == "" then null else $runtime end),
      commitSha: (if $sha == "" then null else $sha end),
      metadata: ({ release: $release, profile: "production" } + (if $store == "" then {} else { store: $store } end))
    }' | post
  echo "- Nexo: recorded the $platform $kind ($status)"
}

ota() {
  local file="${1:-$RUNNER_TEMP/update.json}"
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
    }' | post
    jq -r '"- Nexo: recorded the " + .platform + " update " + .id' <<< "$update"
  done
}

command="${1:?ota, build or submission}"
case "$command" in
  ota) ota "${2:-}" ;;
  build | submission)
    platform="${2:?android or ios}"
    status=$(status_of "${3:?outcome}")
    [ -n "$status" ] || exit 0
    code="${4:-}"
    if [ "$command" = build ]; then
      native build "$platform" "$status" "$code" "$release ($platform build)"
    elif [ "$platform" = android ]; then
      native store_submission android "$status" "$code" "$release to Play (internal + closed)" play
    else
      native store_submission ios "$status" "$code" "$release to TestFlight" testflight
    fi
    ;;
  *)
    echo "unknown command: $command" >&2
    exit 2
    ;;
esac
