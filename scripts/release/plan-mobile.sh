#!/usr/bin/env bash
set -euo pipefail

if [[ $MODE == update && -z $LAST_TAG ]]; then
  echo "::error::Build the first release before publishing an OTA" >&2
  exit 1
fi
if [[ $REQUESTED_PLATFORM == ios && -z $2 ]]; then
  echo "::error::iOS releases are disabled" >&2
  exit 1
fi

plan() {
  local platform=$1 fingerprint=$2
  if [[ -z $fingerprint || ($REQUESTED_PLATFORM != all && $REQUESTED_PLATFORM != "$platform") ]]; then
    echo skip
  elif [[ $MODE != auto ]]; then
    echo "$MODE"
  elif [[ -z $LAST_TAG ]]; then
    echo build
  elif git show-ref --verify --quiet "refs/tags/mobile-$platform-build/$fingerprint"; then
    echo update
  elif [[ $platform == ios ]]; then
    echo build
  else
    # Older Android builds are only on record in EAS.
    local statuses
    statuses=$(eas build:list --platform android --build-profile production --fingerprint-hash "$fingerprint" --limit 50 --json --non-interactive | jq -r 'map(.status) | join(" ")') || return 1
    case " $statuses " in
      *" FINISHED "*) echo update ;;
      *" NEW "* | *" IN_QUEUE "* | *" IN_PROGRESS "*) echo skip ;;
      *) echo build ;;
    esac
  fi
}

android=$(plan android "$1")
ios=$(plan ios "$2")
echo "android=$android"
echo "ios=$ios"
if [[ $android == update && $ios == update ]]; then
  echo ota=all
elif [[ $android == update ]]; then
  echo ota=android
elif [[ $ios == update ]]; then
  echo ota=ios
fi
echo "- Android: $android, iOS: $ios" >> "$GITHUB_STEP_SUMMARY"
