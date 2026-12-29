#!/usr/bin/env bash
# Rebuilds the patched Media3 modules under maven/ from the upstream AARs plus the patches in this
# folder. Run it after changing a patch or MEDIA3.
set -euo pipefail

MEDIA3=1.11.1
HERE="$(cd "$(dirname "$0")" && pwd)"
ANDROID_JAR="${ANDROID_HOME:-$HOME/Android/Sdk}/platforms/android-36/android.jar"
WORK="$(mktemp -d "${XDG_CACHE_HOME:-$HOME/.cache}/media3-patch.XXXXXX")"
trap 'rm -rf "$WORK"' EXIT

google=https://dl.google.com/dl/android/maven2
central=https://repo1.maven.org/maven2
modules="exoplayer effect transformer muxer common decoder extractor datasource container"
fetch() { curl -fsSL "$1" -o "$2"; }
classes() { mkdir -p "$WORK/$1" && unzip -q -o "$WORK/$1.aar" classes.jar -d "$WORK/$1" && echo "$WORK/$1/classes.jar"; }

for module in $modules; do
  fetch "$google/androidx/media3/media3-$module/$MEDIA3/media3-$module-$MEDIA3.aar" "$WORK/$module.aar"
done
fetch "$google/androidx/annotation/annotation-jvm/1.9.1/annotation-jvm-1.9.1.jar" "$WORK/annotation.jar"
fetch "$central/com/google/guava/guava/33.4.8-android/guava-33.4.8-android.jar" "$WORK/guava.jar"
fetch "$central/com/google/errorprone/error_prone_annotations/2.38.0/error_prone_annotations-2.38.0.jar" "$WORK/errorprone.jar"
fetch "$central/org/checkerframework/checker-qual/3.49.3/checker-qual-3.49.3.jar" "$WORK/checker.jar"

classpath="$ANDROID_JAR"
for module in $modules; do classpath="$classpath:$(classes "$module")"; done
classpath="$classpath:$WORK/annotation.jar:$WORK/guava.jar:$WORK/errorprone.jar:$WORK/checker.jar"

# patch_module <module> <revision> "<patch>..." <java package dir> <class>...
patch_module() {
  local module="$1" patched="$MEDIA3-trimo.$2" patches="$3" package="$4"
  shift 4
  local root="libraries/$module/src/main/java/$package"
  local src="$WORK/src-$module" out="$WORK/out-$module" unpacked="$WORK/classes-$module" aar="$WORK/aar-$module"
  local target="$HERE/../maven/androidx/media3/media3-$module/$patched"
  local sources=()
  mkdir -p "$src/$root" "$out" "$unpacked" "$aar"
  for class in "$@"; do
    mkdir -p "$(dirname "$src/$root/$class.java")"
    fetch "https://raw.githubusercontent.com/androidx/media/$MEDIA3/$root/$class.java" "$src/$root/$class.java"
    sources+=("$src/$root/$class.java")
  done
  for file in $patches; do (cd "$src" && patch -p0 --quiet < "$HERE/$file"); done

  javac -nowarn -proc:none -source 11 -target 11 -cp "$classpath" -d "$out" "${sources[@]}" 2>&1 | grep -v "^warning" || true
  (cd "$unpacked" && unzip -q "$WORK/$module/classes.jar")
  for class in "$@"; do
    test -f "$out/$package/$class.class"
    rm -f "$unpacked/$package/$class.class" "$unpacked/$package/$class"\$*.class
  done
  cp -r "$out/." "$unpacked/"
  (cd "$aar" && unzip -q "$WORK/$module.aar")
  jar --create --no-manifest --file "$aar/classes.jar" -C "$unpacked" .
  mkdir -p "$target"
  jar --create --no-manifest --file "$target/media3-$module-$patched.aar" -C "$aar" .
  fetch "$google/androidx/media3/media3-$module/$MEDIA3/media3-$module-$MEDIA3.pom" "$target/media3-$module-$patched.pom"
  sed -i "0,/<version>$MEDIA3<\/version>/s//<version>$patched<\/version>/" "$target/media3-$module-$patched.pom"
  echo "Wrote $target"
}

patch_module common 2 "video-graph.patch" androidx/media3/common VideoGraph
classpath="$WORK/out-common:$classpath"
patch_module exoplayer 32 "preview-cursor.patch playback-video-graph-wrapper.patch media-codec-video-renderer.patch media-codec-renderer.patch exo-player-impl-internal.patch" androidx/media3/exoplayer video/PlaybackVideoGraphWrapper video/MediaCodecVideoRenderer mediacodec/MediaCodecRenderer ExoPlayerImplInternal MediaPeriodQueue source/SampleStream source/ProgressiveMediaPeriod source/ClippingMediaPeriod source/TimeOffsetMediaPeriod
classpath="$WORK/out-exoplayer:$classpath"
patch_module effect 12 "multiple-input-video-graph.patch external-texture-manager.patch frame-dropping-shader-program.patch" androidx/media3/effect DefaultVideoCompositor MultipleInputVideoGraph ExternalTextureManager DefaultFrameDroppingShaderProgram
patch_module transformer 6 "audio-graph.patch audio-graph-input.patch audio-graph-input-audio-sink.patch sequence-renderers-factory.patch batch-audio-decode.patch" androidx/media3/transformer AudioGraph AudioGraphInput AudioGraphInputAudioSink SequenceRenderersFactory ExoAssetLoaderBaseRenderer DefaultDecoderFactory
