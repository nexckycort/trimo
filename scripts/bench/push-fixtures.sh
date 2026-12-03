#!/usr/bin/env bash
# Copies the fixtures to the device's Movies/Pictures folders and indexes them in MediaStore.
set -euo pipefail

dir=${1:-"$(dirname "$0")/fixtures"}
adb shell mkdir -p /sdcard/Movies/trimo-bench /sdcard/Pictures/trimo-bench
for file in "$dir"/*.mp4; do adb push "$file" /sdcard/Movies/trimo-bench/ >/dev/null; done
for file in "$dir"/*.jpg; do adb push "$file" /sdcard/Pictures/trimo-bench/ >/dev/null; done
adb shell content call --uri content://media/ --method scan_volume --arg external_primary >/dev/null
adb shell ls -la /sdcard/Movies/trimo-bench /sdcard/Pictures/trimo-bench
