# Media3 patch (temporary)

The app ships a patched `androidx.media3:media3-exoplayer` (`1.11.1-trimo.1`). The upstream one freezes the Android layered preview (transitions, overlays, stickers): a multi-input `CompositionPlayer` stops rendering when a secondary sequence changes items. Upstream issue: [androidx/media#3533](https://github.com/androidx/media/issues/3533).

## What it is

- **The patch:** `playback-video-graph-wrapper.patch` is the fix proposed in #3533. It applies to `PlaybackVideoGraphWrapper.java`.
- **The build:** `build.sh` downloads the upstream AAR and source, applies the patch and writes the result to `../maven/`.
- **The substitution:** `../build.gradle` substitutes `media3-exoplayer` with the patched version in every module.
- **The related workaround:** in layered mode, `TrimoPreviewView.kt` rebuilds the player on seek instead of calling `seekTo`, because seeks are broken in that graph too. It isn't part of the patch, but it goes away for the same reason.

## When to remove it

Remove all of it once a stable Media3 release fixes #3533. The same goes if the preview moves to `DefaultGlFrameProcessor` (Media3's recommended path from 1.12) and it works on device.

1. Bump `media3Version` in `../build.gradle`, then delete the `rootProject.allprojects { … }` block.
2. Delete `../maven/`, this folder, and the `maven/**` line in the root `.gitattributes`.
3. In `TrimoPreviewView.kt`, delete `rebuildAt` and its calls, and turn scrubbing mode back on for the layered player.
4. On an Android release build, check that a project with a transition and a sticker plays after scrubbing.

## Updating Media3 while the patch is still needed

Change `MEDIA3` in `build.sh` and run it. If the patch no longer applies, re-create it against the new source and bump the `-trimo.N` suffix in `build.sh` and `../build.gradle`.
