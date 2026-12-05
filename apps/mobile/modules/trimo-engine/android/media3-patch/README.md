# Media3 patches (temporary)

The app ships two patched Media3 modules (`media3-exoplayer` `1.11.1-trimo.1`, `media3-effect` `1.11.1-trimo.3`). Without them the Android layered preview (transitions, overlays, stickers) freezes: it runs on a multi-input `CompositionPlayer`, which upstream doesn't finish. Without the `ExternalTextureManager` one, scrubbing now and then fails playback and rebuilds the player.

## What they are

- **`playback-video-graph-wrapper.patch`** (`media3-exoplayer`): the fix proposed in [androidx/media#3533](https://github.com/androidx/media/issues/3533). Upstream stops rendering when a secondary sequence changes items.
- **`multiple-input-video-graph.patch`** (`media3-effect`), two changes to the multi-input graph:
  - It flushes `DefaultVideoCompositor` and the composition frame processor when `MultipleInputVideoGraph` is flushed. Upstream only flushes the pre-processors, so after a seek the compositor keeps frames from the old position and never composites the new ones. With it the layered preview seeks like the single-sequence one, instead of rebuilding the player on every seek.
  - It implements `redraw()`, which upstream throws on: the composition frame processor keeps its last input frame and draws the composition effects on it again. A paused text or timeline-filter edit shows without a seek.
- **`external-texture-manager.patch`** (`media3-effect`): when a flush gives up waiting for a decoder frame, that frame can still reach the input surface afterwards with no frame info registered for it. Upstream then throws `NoSuchElementException` and playback fails; the patch drops the orphan frame.
- **The build:** `build.sh` downloads the upstream AARs and sources, applies the patches and writes the results to `../maven/`.
- **The substitution:** `../build.gradle` substitutes both modules with the patched versions in every module.

## When to remove them

Remove a patch once a stable Media3 release fixes what it covers. The same goes for both if the preview moves to `DefaultGlFrameProcessor` (Media3's recommended path from 1.12) and it works on device.

1. Bump `media3Version` in `../build.gradle`, then drop the module from the `rootProject.allprojects { … }` block (or delete the block).
2. Delete the module under `../maven/` and its patch here; with both gone, delete this folder and the `maven/**` line in the root `.gitattributes`.
3. On an Android release build, check that a project with a transition and a sticker scrubs back and forth, plays after scrubbing and replays from the end, and that undoing a text move while paused updates the preview.

## Updating Media3 while the patches are still needed

Change `MEDIA3` in `build.sh` and run it. If a patch no longer applies, re-create it against the new source. After changing a patch, bump that module's revision (the `-trimo.N` suffix) in `build.sh` and `../build.gradle`.
