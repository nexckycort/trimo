# Media3 patches (temporary)

The app ships two patched Media3 modules (`1.11.1-trimo.1`). Without them the Android layered preview (transitions, overlays, stickers) freezes: it runs on a multi-input `CompositionPlayer`, which upstream doesn't finish.

## What they are

- **`playback-video-graph-wrapper.patch`** (`media3-exoplayer`): the fix proposed in [androidx/media#3533](https://github.com/androidx/media/issues/3533). Upstream stops rendering when a secondary sequence changes items.
- **`video-compositor-flush.patch`** (`media3-effect`): flushes `DefaultVideoCompositor` and the composition frame processor when `MultipleInputVideoGraph` is flushed. Upstream only flushes the pre-processors, so after a seek the compositor keeps frames from the old position and never composites the new ones. With it the layered preview seeks like the single-sequence one, instead of rebuilding the player on every seek.
- **The build:** `build.sh` downloads the upstream AARs and sources, applies the patches and writes the results to `../maven/`.
- **The substitution:** `../build.gradle` substitutes both modules with the patched versions in every module.

## When to remove them

Remove a patch once a stable Media3 release fixes what it covers. The same goes for both if the preview moves to `DefaultGlFrameProcessor` (Media3's recommended path from 1.12) and it works on device.

1. Bump `media3Version` in `../build.gradle`, then drop the module from the `rootProject.allprojects { … }` block (or delete the block).
2. Delete the module under `../maven/` and its patch here; with both gone, delete this folder and the `maven/**` line in the root `.gitattributes`.
3. On an Android release build, check that a project with a transition and a sticker scrubs back and forth, plays after scrubbing and replays from the end.

## Updating Media3 while the patches are still needed

Change `MEDIA3` in `build.sh` and run it. If a patch no longer applies, re-create it against the new source and bump the `-trimo.N` suffix in `build.sh` and `../build.gradle`.
