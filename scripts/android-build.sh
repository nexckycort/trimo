#!/usr/bin/env bash
# Runs a local Gradle build without taking the machine down: one at a time, never next to an emulator,
# only with memory to spare, and with no daemon left behind. Arguments go to ./gradlew.
#
#   scripts/android-build.sh assembleRelease -PreactNativeArchitectures=x86_64
#
# TRIMO_BUILD_FORCE=1 skips the emulator and memory checks.
set -euo pipefail

(($#)) || { echo >&2 "usage: android-build.sh <gradle tasks and flags>"; exit 2; }

min_free_gb=${TRIMO_BUILD_MIN_FREE_GB:-6}
max_swap_pct=${TRIMO_BUILD_MAX_SWAP_PCT:-70}
android="$(cd "$(dirname "$0")/.." && pwd)/apps/mobile/android"

if [[ ! -x $android/gradlew ]]; then
  echo >&2 "android-build: no Android project yet. Run: cd apps/mobile && pnpm exec expo prebuild --platform android --no-install"
  exit 1
fi

if command -v flock >/dev/null; then
  mkdir -p "${XDG_CACHE_HOME:-$HOME/.cache}"
  exec 9>"${XDG_CACHE_HOME:-$HOME/.cache}/trimo-android-build.lock"
  if ! flock -n 9; then
    echo >&2 "android-build: waiting for another build to finish"
    flock 9
  fi
fi

problems=()
if pgrep '^qemu-system' >/dev/null; then
  problems+=("an Android emulator is running: stop it with 'adb -s <serial> emu kill' if it is yours")
fi
if [[ -r /proc/meminfo ]]; then
  read -r free_gb swap_pct < <(awk '
    { kb[$1] = $2 }
    END {
      used = kb["SwapTotal:"] - kb["SwapFree:"]
      printf "%d %d\n", kb["MemAvailable:"] / 1048576, kb["SwapTotal:"] ? used * 100 / kb["SwapTotal:"] : 0
    }' /proc/meminfo)
  ((free_gb >= min_free_gb)) || problems+=("only $free_gb GB of memory available, the build needs $min_free_gb")
  ((swap_pct <= max_swap_pct)) || problems+=("swap is $swap_pct% full; systemd-oomd kills the session at 90%")
fi

if ((${#problems[@]})) && [[ ${TRIMO_BUILD_FORCE:-} != 1 ]]; then
  {
    echo "android-build: not starting the build:"
    printf '  - %s\n' "${problems[@]}"
    daemons=$(pgrep -f 'GradleDaemon|KotlinCompileDaemon' | paste -sd ' ' || true)
    [[ -z $daemons ]] || echo "  Gradle and Kotlin daemons alive (they may belong to another session): $daemons"
    echo "Free memory, or build in CI: the 'e2e' and 'benchmark' labels build the APKs. TRIMO_BUILD_FORCE=1 builds anyway."
  } >&2
  exit 1
fi

cd "$android"
./gradlew "$@" --no-daemon -Dorg.gradle.workers.max=2 -Dtrimo.cmakeJobs=2 9>&-
