#!/usr/bin/env bash
# Runs the Macrobenchmark suite on Firebase Test Lab phones and downloads metrics and Perfetto traces. See docs/performance.md.
set -euo pipefail

root=$(cd "$(dirname "$0")/../.." && pwd)
gcloud=${GCLOUD:-$(command -v gcloud || echo "$HOME/.local/opt/google-cloud-sdk/bin/gcloud")}
project=${TRIMO_PERF_PROJECT:-trimo-perf}
devices=${TRIMO_PERF_DEVICES:-"a06:35"}
apks=${TRIMO_PERF_APKS:-}
run=trimo-$(date +%Y%m%d-%H%M%S)
out=${TRIMO_PERF_OUT:-"$root/scripts/bench/results/$run"}

if [[ -z $apks ]]; then
  bun "$root/scripts/bench/make-project.ts"
  (cd "$root/apps/mobile" && pnpm exec expo prebuild --platform android --no-install)
  "$root/scripts/android-build.sh" :app:assembleRelease :benchmark:assembleRelease -Ptrimo.benchmark
  apks=$(mktemp -d)
  cp "$root/apps/mobile/android/app/build/outputs/apk/release/app-release.apk" \
    "$root/apps/mobile/benchmark/build/outputs/apk/release/benchmark-release.apk" "$apks"
fi

tests=${TRIMO_PERF_TESTS:-"class com.vornway.trimo.benchmark.TrimoBenchmark"}

device_args=()
for device in $devices; do
  device_args+=(--device "model=${device%%:*},version=${device##*:},locale=en,orientation=portrait")
done

mkdir -p "$out"
status=0
"$gcloud" firebase test android run --project "$project" --type instrumentation \
  --app "$(find "$apks" -name app-release.apk | head -1)" \
  --test "$(find "$apks" -name benchmark-release.apk | head -1)" \
  "${device_args[@]}" --test-targets "$tests" \
  --timeout "${TRIMO_PERF_TIMEOUT:-45m}" --results-dir "$run" \
  --no-record-video --no-performance-metrics --no-auto-google-login \
  --directories-to-pull /sdcard/Android/media/com.vornway.trimo.benchmark \
  --environment-variables '^;^androidx.benchmark.suppressErrors=EMULATOR,LOW-BATTERY;androidx.benchmark.dropShaders.enable=false;trimo.baselineProfile=true' \
  2>&1 | tee "$out/testlab.log" || status=$?

if grep -q TEST_QUOTA_EXCEEDED "$out/testlab.log"; then
  echo >&2 "testlab: today's Test Lab quota is used up, so nothing ran. Try again tomorrow, or use a virtual device: TRIMO_PERF_DEVICES=\"MediumPhone.arm:34\""
  exit 1
fi

bucket=$(grep -o 'test-lab-[a-z0-9-]*' "$out/testlab.log" | head -1)
"$gcloud" storage cp --recursive --project "$project" "gs://$bucket/$run/*" "$out" >/dev/null
bun "$root/scripts/bench/summarize.ts" "$out" | tee "$out/summary.md"
exit "$status"
