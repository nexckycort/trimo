# Media3 patches (temporary)

The app ships four patched Media3 modules (`media3-common` `1.11.1-trimo.2`, `media3-exoplayer` `1.11.1-trimo.4`, `media3-effect` `1.11.1-trimo.10`, `media3-transformer` `1.11.1-trimo.2`). Without them the Android layered preview (transitions, overlays, stickers) freezes: it runs on a multi-input `CompositionPlayer`, which upstream doesn't finish. Without the `ExternalTextureManager` one, scrubbing now and then fails playback and rebuilds the player.

## What they are

- **`playback-video-graph-wrapper.patch`** (`media3-exoplayer`): the fix proposed in [androidx/media#3533](https://github.com/androidx/media/issues/3533). Upstream stops rendering when a secondary sequence changes items.
- **`video-graph.patch`** (`media3-common`), **`multiple-input-video-graph.patch`** (`media3-effect`) and the per-input flush in **`playback-video-graph-wrapper.patch`**: in the layered preview every sequence player feeds one multi-input video graph, and upstream flushes all of it whenever any one of them resets: a seek, a lane changing clips, a prewarmed renderer. The other inputs lose the frames they already queued and don't send them again (a lane already at the seek position doesn't even reset), so the compositor waits forever and the preview freezes while the playhead runs: after a seek into a transition, after pausing in one, on replay from the end. `VideoGraph.flush(inputIndex)` flushes one input; the primary input also flushes the compositor's output and the composition stage, so the layered preview seeks like the single-sequence one instead of rebuilding the player.
- The layered composition keeps replay caching disabled. The local redraw override is removed: paused layered edits use the seek redraw path, and single-sequence previews retain replay caching.
- A secondary input reports the final timestamp of each clip to the compositor. Its last frame remains usable while paused: requiring a second frame at that point can wait on the next item, which cannot start before playback advances. The normal nearest-frame selection remains in effect elsewhere. Only the primary input signals the end of the shared output; a secondary clip ending must not end the composition.
- Secondary gap bitmaps keep the compositor canvas size through `Presentation`. Otherwise a 16 × 16 gap resizes the preprocessor's texture pool while the compositor still owns its previous video frames; later releases can free and reuse textures that remain queued. The fixed-size primary clock stays at 16 × 16.
- **`sequence-renderers-factory.patch`** also activates the real video sink before enabling a video renderer whenever prewarming is disabled. A video after a gap can be enabled with `mayRenderStartOfStream=false`; upstream initially sends its decoded frames to a placeholder surface and never replaces it in that mode.
- **`external-texture-manager.patch`** (`media3-effect`): when a flush gives up waiting for a decoder frame, that frame can still reach the input surface afterwards with no frame info registered for it. Upstream then throws `NoSuchElementException` and playback fails; the patch drops the orphan frame.
- **`audio-graph.patch`** (`media3-transformer`): in the layered preview, a lane whose next item starts after a gap re-enables its audio renderer, which registers a new `AudioGraph` input while the mixer is running, or gives a new item to an input that had already ended. Upstream never adds such an input to the mixer: it feeds the new one anyway and playback fails with `IllegalStateException: Source not found.`, and the ended one never takes data again, so the lane never gets ready and the preview freezes at the cut. The patch adds both to the mixer on the next pass and only feeds inputs the mixer knows.
- **`media-codec-video-renderer.patch`** (`media3-exoplayer`) and **`sequence-renderers-factory.patch`** (`media3-transformer`): with renderer prewarming, a lane enables the renderer for its next item (a clip, or the image renderer of a gap) ahead of time. Paused, it's enabled as not joining, so it flushes its input of the video graph, which the lane's current item is still feeding: those frames are lost and Play freezes just before a lane switch. The patches skip that flush for a renderer enabled ahead of its stream, which has no frames there yet.
- **The build:** `build.sh` downloads the upstream AARs and sources, applies the patches and writes the results to `../maven/`.
- **The substitution:** `../build.gradle` substitutes the patched modules with the patched versions in every module.

## When to remove them

Remove a patch once a stable Media3 release fixes what it covers. The same goes for all of them if the preview moves to `DefaultGlFrameProcessor` (Media3's recommended path from 1.12) and it works on device.

1. Bump `media3Version` in `../build.gradle`, then drop the module from the `rootProject.allprojects { … }` block (or delete the block).
2. Delete the module under `../maven/` and its patch here; with all of them gone, delete this folder and the `maven/**` line in the root `.gitattributes`.
3. On an Android release build, check that a project with a transition and a sticker scrubs back and forth, plays after scrubbing and replays from the end, plays after a seek into a transition and after pausing in one and scrubbing, and that undoing a text move while paused updates the preview.

## Updating Media3 while the patches are still needed

Change `MEDIA3` in `build.sh` and run it. If a patch no longer applies, re-create it against the new source. After changing a patch, bump that module's revision (the `-trimo.N` suffix) in `build.sh` and `../build.gradle`.
