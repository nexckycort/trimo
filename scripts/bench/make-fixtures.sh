#!/usr/bin/env bash
# Generates the Android benchmark media set (docs/benchmarks) with ffmpeg on the host.
set -euo pipefail

rm -f "${1:-$(dirname "$0")/fixtures}"/*.part

out=${1:-"$(dirname "$0")/fixtures"}
mkdir -p "$out"
cd "$out"

src() { echo "testsrc2=size=$1:rate=$2,format=yuv420p"; }
tone="sine=frequency=440:sample_rate=48000"

encode() {
  local name=$1 size=$2 rate=$3 seconds=$4
  shift 4
  [[ -s $name ]] && return
  ffmpeg -hide_banner -loglevel error -y \
    -f lavfi -i "$(src "$size" "$rate")" -f lavfi -i "$tone" -t "$seconds" \
    "$@" -c:a aac -b:a 128k -shortest -movflags +faststart -f mp4 "$name.part"
  mv "$name.part" "$name"
}

encode 01-1080p30-h264.mp4 1920x1080 30 30 -c:v libx264 -profile:v high -preset veryfast -b:v 12M -g 30
encode 02-4k30-hevc-gop2s.mp4 3840x2160 30 30 -c:v libx265 -preset ultrafast -b:v 30M -tag:v hvc1 \
  -x265-params "keyint=60:min-keyint=60:scenecut=0:log-level=error"
encode 03-4k60-h264.mp4 3840x2160 60 15 -c:v libx264 -profile:v high -level 5.2 -preset ultrafast -b:v 45M -g 60
encode 05-720p-lowbitrate.mp4 1280x720 30 60 -c:v libx264 -preset veryfast -b:v 600k -maxrate 700k -bufsize 1400k -g 60

if [[ ! -s 04-vertical-1080x1920-rot90.mp4 ]]; then
  encode vertical-landscape.tmp.mp4 1920x1080 30 30 -c:v libx264 -preset veryfast -b:v 12M -g 30
  ffmpeg -hide_banner -loglevel error -y -display_rotation:v:0 90 -i vertical-landscape.tmp.mp4 \
    -c copy -movflags +faststart -f mp4 04.part
  mv 04.part 04-vertical-1080x1920-rot90.mp4
  rm vertical-landscape.tmp.mp4
fi

if [[ ! -s 06-vfr.mp4 ]]; then
  ffmpeg -hide_banner -loglevel error -y \
    -f lavfi -i "$(src 1920x1080 60)" -f lavfi -i "$tone" -t 30 \
    -vf "select='lt(mod(n\,10)\,3)+eq(mod(n\,7)\,0)'" -fps_mode vfr \
    -c:v libx264 -preset veryfast -b:v 10M -c:a aac -shortest -movflags +faststart -f mp4 06.part
  mv 06.part 06-vfr.mp4
fi

[[ -s 07-photo-12mp.jpg ]] || ffmpeg -hide_banner -loglevel error -y \
  -f lavfi -i "testsrc2=size=4000x3000:rate=1" -frames:v 1 -q:v 2 -update 1 07-photo-12mp.jpg

for i in $(seq -w 1 12); do
  case $((10#$i % 3)) in
    0) encode "mix-$i.mp4" 1920x1080 30 5 -c:v libx264 -preset veryfast -b:v 10M -g 30 ;;
    1) encode "mix-$i.mp4" 1280x720 30 4 -c:v libx264 -preset veryfast -b:v 3M -g 30 ;;
    2) encode "mix-$i.mp4" 1080x1920 30 6 -c:v libx264 -preset veryfast -b:v 10M -g 30 ;;
  esac
done

ls -la
