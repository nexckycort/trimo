#!/usr/bin/env bash
# Runs the Media3 classes the app ships against a fake OpenGL that reuses deleted names, as drivers do.
# It covers frame-dropping-shader-program.patch, multiple-input-video-graph.patch, audio-graph-input-audio-sink.patch
# and sequence-renderers-factory.patch in media3-patch: on a device they all fail as races.
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
ENGINE="$HERE/../../apps/mobile/modules/trimo-engine/android"
CACHE="${XDG_CACHE_HOME:-$HOME/.cache}"
mkdir -p "$CACHE"
WORK="$(mktemp -d "$CACHE/media3-test.XXXXXX")"
trap 'rm -rf "$WORK"' EXIT

google=https://dl.google.com/dl/android/maven2
central=https://repo1.maven.org/maven2
version="$(sed -nE "s/^def media3Version = '(.*)'$/\1/p" "$ENGINE/build.gradle")"
android_jar="$(ls "${ANDROID_HOME:-$HOME/Android/Sdk}"/platforms/android-*/android.jar | sort -V | tail -n 1)"

classpath=""
for module in common effect exoplayer transformer decoder; do
  revision="$(sed -nE "s/.*\[.*\b$module: ([0-9]+).*\]\.each.*/\1/p" "$ENGINE/build.gradle")"
  aar="$ENGINE/maven/androidx/media3/media3-$module/$version-trimo.$revision/media3-$module-$version-trimo.$revision.aar"
  if [ -z "$revision" ]; then
    aar="$WORK/$module.aar"
    curl -fsSL --retry 5 --retry-all-errors "$google/androidx/media3/media3-$module/$version/media3-$module-$version.aar" -o "$aar"
  fi
  echo "media3-$module $version${revision:+-trimo.$revision}"
  unzip -qp "$aar" classes.jar > "$WORK/$module.jar"
  classpath="$classpath:$WORK/$module.jar"
done
for jar in "$central/com/google/guava/guava/33.4.8-android/guava-33.4.8-android.jar" \
  "$central/com/google/guava/failureaccess/1.0.3/failureaccess-1.0.3.jar" \
  "$google/androidx/annotation/annotation-jvm/1.9.1/annotation-jvm-1.9.1.jar"; do
  curl -fsSL --retry 5 --retry-all-errors "$jar" -o "$WORK/$(basename "$jar")"
  classpath="$classpath:$WORK/$(basename "$jar")"
done
classpath="$classpath:$android_jar"

find "$HERE" -name '*.java' -print0 | xargs -0 javac -nowarn -d "$WORK/out" -cp "$classpath"
for test in effect.FrameDroppingLanesTest effect.LayeredGraphEndTest transformer.ShortTailAudioTest transformer.GapAfterSeekTest; do
  java -cp "$WORK/out$classpath" "androidx.media3.$test"
done
