#!/usr/bin/env bash
# Rebuilds maven/androidx/media3/media3-exoplayer/<PATCHED> from the upstream AAR plus
# playback-video-graph-wrapper.patch (androidx/media#3533). Run it after changing the patch or MEDIA3.
set -euo pipefail

MEDIA3=1.11.1
PATCHED="$MEDIA3-trimo.1"
HERE="$(cd "$(dirname "$0")" && pwd)"
OUT="$HERE/../maven/androidx/media3/media3-exoplayer/$PATCHED"
ANDROID_JAR="${ANDROID_HOME:-$HOME/Android/Sdk}/platforms/android-36/android.jar"
WORK="$(mktemp -d "${XDG_CACHE_HOME:-$HOME/.cache}/media3-patch.XXXXXX")"
trap 'rm -rf "$WORK"' EXIT

google=https://dl.google.com/dl/android/maven2
central=https://repo1.maven.org/maven2
fetch() { curl -fsSL "$1" -o "$2"; }
classes() { mkdir -p "$WORK/$1" && unzip -q -o "$WORK/$1.aar" classes.jar -d "$WORK/$1" && echo "$WORK/$1/classes.jar"; }

for module in exoplayer common decoder extractor datasource container; do
  fetch "$google/androidx/media3/media3-$module/$MEDIA3/media3-$module-$MEDIA3.aar" "$WORK/$module.aar"
done
fetch "$google/androidx/annotation/annotation-jvm/1.9.1/annotation-jvm-1.9.1.jar" "$WORK/annotation.jar"
fetch "$central/com/google/guava/guava/33.4.8-android/guava-33.4.8-android.jar" "$WORK/guava.jar"
fetch "$central/com/google/errorprone/error_prone_annotations/2.38.0/error_prone_annotations-2.38.0.jar" "$WORK/errorprone.jar"
fetch "$central/org/checkerframework/checker-qual/3.49.3/checker-qual-3.49.3.jar" "$WORK/checker.jar"

classpath="$ANDROID_JAR"
for module in exoplayer common decoder extractor datasource container; do classpath="$classpath:$(classes "$module")"; done
classpath="$classpath:$WORK/annotation.jar:$WORK/guava.jar:$WORK/errorprone.jar:$WORK/checker.jar"

source="libraries/exoplayer/src/main/java/androidx/media3/exoplayer/video/PlaybackVideoGraphWrapper.java"
mkdir -p "$WORK/src/$(dirname "$source")"
fetch "https://raw.githubusercontent.com/androidx/media/$MEDIA3/$source" "$WORK/src/$source"
(cd "$WORK/src" && patch -p0 --quiet < "$HERE/playback-video-graph-wrapper.patch")

mkdir -p "$WORK/out"
javac -nowarn -proc:none -source 11 -target 11 -cp "$classpath" -d "$WORK/out" "$WORK/src/$source" 2>&1 | grep -v "^warning" || true
test -f "$WORK/out/androidx/media3/exoplayer/video/PlaybackVideoGraphWrapper.class"

mkdir -p "$WORK/classes" && (cd "$WORK/classes" && unzip -q "$WORK/exoplayer/classes.jar")
rm "$WORK"/classes/androidx/media3/exoplayer/video/PlaybackVideoGraphWrapper*.class
cp -r "$WORK/out/androidx" "$WORK/classes/"
mkdir -p "$WORK/aar" && (cd "$WORK/aar" && unzip -q "$WORK/exoplayer.aar")
jar --create --no-manifest --file "$WORK/aar/classes.jar" -C "$WORK/classes" .
jar --create --no-manifest --file "$WORK/patched.aar" -C "$WORK/aar" .

mkdir -p "$OUT"
cp "$WORK/patched.aar" "$OUT/media3-exoplayer-$PATCHED.aar"
fetch "$google/androidx/media3/media3-exoplayer/$MEDIA3/media3-exoplayer-$MEDIA3.pom" "$OUT/media3-exoplayer-$PATCHED.pom"
sed -i "0,/<version>$MEDIA3<\/version>/s//<version>$PATCHED<\/version>/" "$OUT/media3-exoplayer-$PATCHED.pom"
echo "Wrote $OUT"
