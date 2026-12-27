#!/usr/bin/env bash
# Measures the release build on the connected device. See docs/benchmarks for how to read the output.
set -euo pipefail

pkg=${TRIMO_PACKAGE:-com.vornway.trimo2}
cmd=${1:?usage: measure.sh coldstart|drag|mem|marks|reset-marks}

screen() { adb shell wm size | awk -F'[ x]' '{print $(NF-1), $NF}'; }

case $cmd in
  coldstart)
    runs=${2:-5}
    for _ in $(seq "$runs"); do
      adb shell am force-stop $pkg
      sleep 1
      adb shell am start -W -n $pkg/.MainActivity | awk '/TotalTime/ {print $2}'
      sleep 2
    done | sort -n | awk '{a[NR]=$1} END {printf "cold start ms: median=%g min=%d max=%d runs=%d\n", (a[int((NR+1)/2)] + a[int((NR+2)/2)])/2, a[1], a[NR], NR}'
    ;;
  drag)
    # Timeline row at 83.5% of the screen height; one slow drag each way, 10 s in total.
    read -r w h < <(screen)
    y=$((h * 835 / 1000))
    adb shell dumpsys gfxinfo $pkg reset >/dev/null
    adb shell input swipe $((w * 9 / 10)) $y $((w / 10)) $y 5000
    adb shell input swipe $((w / 10)) $y $((w * 9 / 10)) $y 5000
    adb shell dumpsys gfxinfo $pkg | grep -E "Total frames rendered|Janky frames|Number Missed Vsync|Number High input latency|Number Slow UI thread|Number Slow bitmap uploads|Number Slow issue draw commands|Number Frame deadline missed|50th percentile|90th percentile|95th percentile|99th percentile" | sed 's/^ *//'
    ;;
  mem)
    adb shell dumpsys meminfo $pkg | grep -E "TOTAL PSS|TOTAL RSS|Native Heap|Graphics|Java Heap|Code:|Stack:|System:" | sed 's/^ *//' | head -12
    ;;
  reset-marks)
    adb logcat -c
    ;;
  marks)
    adb logcat -d | grep -E "TrimoBench" | sed -E 's/^([0-9-]+ [0-9:.]+).*(TrimoBench[^:]*:? ?)/\1 /'
    ;;
esac
