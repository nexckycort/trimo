#!/usr/bin/env bash
# Benchmarks the project open in the editor, right after its media was imported.
# Needs the temporary TrimoBench log lines in the engine (see docs/benchmarks).
set -euo pipefail

name=${1:?usage: case.sh <name>}
dir=$(dirname "$0")
out=$dir/fixtures/results/$name
mkdir -p "$out"
read -r w h < <(adb shell wm size | awk -F'[ x]' '{print $(NF-1), $NF}')
tap() { adb shell input tap $((w * $1 / 1000)) $((h * $2 / 1000)); }
marks() { adb logcat -d | grep TrimoBench | sed -E 's/^[0-9-]+ ([0-9:.]+).*TrimoBench[^ ]* */\1 /'; }
fps() { python3 "$dir/fixtures/tools/trace_processor" -q "$dir/frames.sql" "$1" 2>/dev/null | tail -1; }

"$dir/trace-drag.sh" "$out/drag-original.pftrace" >/dev/null
sleep 2
{ echo "== scrub before proxy"; marks; echo "frames,span_s,fps,gaps,dropped,worst_ms"; fps "$out/drag-original.pftrace"; } > "$out/original.txt"

[[ ${2:-} == image ]] || for _ in $(seq 120); do marks | grep -qE "proxy |proxyFailed" && break; sleep 5; done
{ echo "== proxy"; marks | grep -E "proxy|compositionReady"; } >> "$out/original.txt"
tap 527 781; sleep 1; tap 527 781; sleep 4
adb logcat -c
"$dir/trace-drag.sh" "$out/drag-proxy.pftrace" >/dev/null
sleep 2
{ echo "== scrub with proxy"; marks; echo "frames,span_s,fps,gaps,dropped,worst_ms"; fps "$out/drag-proxy.pftrace"; } > "$out/proxy.txt"

adb logcat -c
for _ in 1 2 3; do tap 527 781; sleep 2.5; tap 527 781; sleep 2; done
tap 63 47; sleep 2
for _ in 1 2 3; do tap 500 220; sleep 5; tap 63 47; sleep 2; done
tap 500 220; sleep 6
{ echo "== play, open"; marks | grep -v "seek ms"; echo "== memory"; "$dir/measure.sh" mem; } > "$out/play-open-mem.txt"
tap 63 47
cat "$out"/original.txt "$out"/proxy.txt "$out"/play-open-mem.txt | grep -vE "seek ms=[0-9]+ scrubbing=true"
