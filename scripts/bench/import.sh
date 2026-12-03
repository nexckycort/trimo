#!/usr/bin/env bash
# Starts a new project from the photo picker item at (x, y), in thousandths of the screen,
# after scrolling the picker down once. Positions depend on the fixtures pushed by push-fixtures.sh.
set -euo pipefail

read -r w h < <(adb shell wm size | awk -F'[ x]' '{print $(NF-1), $NF}')
tap() { adb shell input tap $((w * $1 / 1000)) $((h * $2 / 1000)); }
tap 500 131
sleep 3
adb shell input swipe $((w / 2)) $((h * 85 / 100)) $((w / 2)) $((h * 35 / 100)) 400
sleep 2
tap "$1" "$2"
sleep 1
tap 820 925
sleep 6
