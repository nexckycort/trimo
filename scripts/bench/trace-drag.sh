#!/usr/bin/env bash
# Records a Perfetto trace (sched, atrace, SurfaceFlinger FrameTimeline) of a 10 s timeline drag.
set -euo pipefail

out=${1:-"$(dirname "$0")/fixtures/drag.perfetto-trace"}
read -r w h < <(adb shell wm size | awk -F'[ x]' '{print $(NF-1), $NF}')
y=$((h * 835 / 1000))

adb shell "cat > /data/misc/perfetto-configs/trimo-drag.pbtxt" <<'CFG'
buffers { size_kb: 65536 fill_policy: RING_BUFFER }
data_sources { config { name: "android.surfaceflinger.frametimeline" } }
data_sources { config { name: "linux.ftrace" ftrace_config {
  ftrace_events: "sched/sched_switch" ftrace_events: "power/cpu_frequency"
  atrace_categories: "gfx" atrace_categories: "view" atrace_categories: "input" atrace_categories: "video"
  atrace_apps: "com.vornway.trimo2" } } }
data_sources { config { name: "linux.process_stats" } }
duration_ms: 12000
CFG
adb shell perfetto --txt -c /data/misc/perfetto-configs/trimo-drag.pbtxt -o /data/misc/perfetto-traces/drag.pftrace >/dev/null 2>&1 &
sleep 1
adb shell input swipe $((w * 9 / 10)) $y $((w / 10)) $y 5000
adb shell input swipe $((w / 10)) $y $((w * 9 / 10)) $y 5000
wait
adb pull /data/misc/perfetto-traces/drag.pftrace "$out" >/dev/null 2>&1
echo "$out"
