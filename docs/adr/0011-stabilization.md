# 11. Stabilization is analyzed once and rendered as a transform

Status: accepted. [Platform APIs, work packages and engines](0011-stabilization-engines.md) says what each platform implements, who builds what and how each engine renders it.

**Motion is analyzed only when the user asks**: turning Estabilizar on for a clip, tapping Analyze in its panel, or choosing Wait before an export. Never on import, project open, templates, replace, reverse or any background prefetch.

## Decision

Stabilizing a clip ("Estabilizar") has three parts:

1. **Analysis** (each engine, once per video asset): estimate how the picture moves between frames and save it as a **motion track**, a JSON file next to the proxy.
2. **Smoothing** (`packages/core`, pure TypeScript): turn a motion track and a strength into a **stabilization file**: one corrective transform per analyzed frame plus one zoom.
3. **Rendering** (each engine): the engine timeline points at the stabilization file; the engine takes the sample of the frame it shows inside the pass that already frames the clip.

Both files are caches, like proxies ([ADR 3](0003-proxy-media.md)): keyed by asset, never in the project file.

### Project model (`packages/core/src/project.ts`, `stabilize.ts`)

- `Clip.stabilize: Schema.optionalKey(Schema.NullOr(ClipStabilize))`, `ClipStabilize = { strength: Unit }`. An optional key, like `effect` and `lut`: older files decode unchanged and `PROJECT_VERSION` stays at 2. No migration.
- `STABILIZE_LEVELS = { low: 0.3, medium: 0.6, high: 1 }`, `STABILIZE_LEVEL_NAMES`, `stabilizeLevelOf(clip)` (nearest level, `null` when off).
- `stabilizedAsset(project, clip)`: the video asset the engine plays for the clip, i.e. the reversed asset when `clip.reversed` resolves, else `clip.assetId`; `undefined` for photos. A reversed file is its own asset and gets its own analysis.
- `canStabilize(project, clip)`; `setClipStabilization(project, clipId, strength | null)`: clamps to 0–1, rounds to hundredths, `0`/`null` stores `null`, returns the same project when nothing changes or the clip plays no video.
- `motionTrackKey(assetId, estimator)` = `` `${assetId}.motion${MOTION_TRACK_VERSION}-${estimator}` `` (`a1.motion2-vision1`), where `estimator` names the platform's estimator and its revision (`vision1` on iOS, `android2`, `web2`). **Any change to an estimator's output bumps its revision**, so old tracks are never reused.
- `stabilizationKey(assetId, strength)` = `` `${assetId}.stab${STABILIZATION_VERSION}-${Math.round(strength * 100)}` `` (`a1.stab2-60`), the key of a stabilization in `StabilizationState.uris` and in the engine timeline. The versions are in the names, so a file is never adopted by code that reads another version: **a change to the track format or the analyzer rules bumps `MOTION_TRACK_VERSION`, a change to smoothing or sampling bumps `STABILIZATION_VERSION`** (and `Stabilization.supportedVersion` in Swift and Kotlin).
- `stabilizationTarget(project, clip)` → `{ asset, strength, key } | undefined`; `stabilizationTargets(project)`: the targets of every clip, unique by key.
- `StabilizationState = { uris: Record<key, uri>; unavailable: assetId[]; unanalyzed: assetId[]; analyzed: assetId[] }` and `stabilizationStatus(state, target)` → `'off'` (no target), `'ready'` (key in `uris`), `'unavailable'` (asset listed), `'ready'` (in `analyzed`: the track exists, another level is only smoothed), `'needsAnalysis'` (in `unanalyzed`: no track, and the user hasn't asked) or `'analyzing'`. Both apps keep this state; the panels read only this function. `pendingStabilizations(project, state)`: targets without a file, except `unavailable` (export warning).
- Splitting, undo and redo keep `stabilize`; moving a clip to an overlay, filling a template slot (`fillSlot`) and replacing a clip's media (`replaceClipMedia`) drop it. Reversing keeps it, but the reversed file is another asset: `needsAnalysis` until the user asks.

### Files

Under `<documents>/proxies/` on mobile and `proxies/` in OPFS on the web: the motion track is `<motionTrackKey>.json` (`a1.motion2-vision1.json`), a stabilization `stabilizationFileName(stabilizationKey, estimator)` = `<stabilizationKey>-<estimator>.json` (`a1.stab2-60-android2.json`). With the estimator in the name, a new estimator revision never adopts an old file.

Deleting an asset's media deletes every file in `proxies/` whose name starts with `<assetId>.`. Writers write a temporary file whose name also starts with `<assetId>.` (e.g. `a1.motion2-vision1.json.<uuid>.tmp`), then rename it over the target atomically.

### Motion track, version 2 (`motion-track.ts`: `MotionTrack`, `decodeMotionTrack(json) → MotionTrack | null`)

```json
{ "version": 2, "width": 320, "height": 180, "timesUs": [0, 33333, 66667],
  "dx": [0, -0.0021, 0.0004], "dy": [0, 0.0009, -0.0012],
  "rotation": [0, 0.0006, -0.0002], "scale": [1, 1.0003, 0.9998],
  "confidence": [1, 0.93, 0], "cut": [false, false, false] }
```

- `width`, `height`: size of the analyzed frames, upright (rotation metadata applied). Only the ratio is used.
- `timesUs`: presentation time of each analyzed frame in the media's own timeline (the clock of `EngineSegment.inUs`/`outUs`), integer µs ≥ 0, strictly ascending.
- Sample `i` is how the scene moved in the picture from analyzed frame `i − 1` to frame `i`; sample `0` is `0, 0, 0, 1`. With `c` the frame center, a point at `p` (pixels, origin top left, y down) in frame `i − 1` is in frame `i` at

  ```
  p' = c + scale · R(rotation) · (p − c) + (dx · width, dy · height)      R(a) = [cos a, −sin a; sin a, cos a]
  ```

  `dx`, `dy` are fractions of width and height; `rotation` is radians, positive clockwise on screen; `scale > 1` when the picture grows. Camera pans right → `dx < 0`.
- `confidence` (0–1) says how much the analyzer trusts sample `i`; below 0.5 (`MIN_MOTION_CONFIDENCE`) the sample is ignored (a flat wall, a failed registration: write the identity and 0). A kept estimate is at least 0.5 (Android and web: `0.5 + 0.5 · share`; iOS: 1). `cut` is `true` where the analyzer saw a scene change; smoothing decides whether it is one (Smoothing, step 1).
- All arrays have the same length, values are finite, `scale > 0`. Analyzers round `dx`, `dy`, `rotation` and `scale` to 1e-6 (no `-0`). A file that fails the Effect `Schema` (one check per array, not per number) is treated as missing: `needsAnalysis`.

Analyzer rules, identical on every platform:

- Read the proxy, waiting for it while it is being made; read the original when there is none or it has fewer frames (Android proxies are capped at 30 fps). Decode with the platform decoder ([ADR 1](0001-platform-codecs.md)) at most 320 px on the long side (`MOTION_ANALYSIS_SIZE`).
- Analyze the first frame, then each frame whose presentation time is at least 15,000 µs after the last analyzed one (`MOTION_SAMPLE_INTERVAL_US`): **every frame up to 60 fps**, every other at 120. Times are the frames' real presentation times, so a variable frame rate needs nothing special.
- Keep only the previous and the current frame.

### Stabilization file, version 2 (`stabilization.ts`: `Stabilization`, `encodeStabilization`, `decodeStabilization`)

```json
{ "version": 2, "zoom": 1.0731, "timesUs": [0, 33333], "tx": [0.0012, 0.0031], "ty": [-0.0004, -0.0011], "rotation": [0.0001, -0.0004], "scale": [1, 0.9998] }
```

`timesUs` are the track's. `tx`, `ty` (fractions of the source's width and height), `rotation` (radians, clockwise positive) and `scale` are the correction for the frame at that time; `zoom ≥ 1` is one number for the file. Values are rounded to 1e-5 (`rotation` 1e-6, `zoom` up to 1e-4).

**Sampling** (`sampleStabilization(file, timeUs) → { tx, ty, rotation, scale }`, mirrored in Swift, Kotlin and the web engine). `timeUs` is the media time of the frame being shown (`inUs + (t − startUs) · speed`, or the decoded frame's own presentation time when the engine has it), not timeline time, so speed and trims need nothing special. **The correction is the sample with the largest time ≤ `timeUs + 2,000` µs (`STABILIZATION_TOLERANCE_US`), found by binary search; before the first sample, the first. Never interpolate between two samples**: the picture is one decoded frame, and blending its correction with the next frame's makes the stabilized picture judder whenever the output rate differs from the source rate (a 30 fps clip in a 60 fps timeline). The tolerance absorbs time-base rounding, including the up to ~9 µs between a proxy's timestamps (where the track was measured) and the original's (export), so the rule is never strict; it stays far under the 15 ms between analyzed frames. Not the nearest sample: an engine that derives `timeUs` from composition time (iOS) asks for times between frames, and the frame on screen is the earlier one (a 30 fps clip in a 60 fps timeline would take the next frame's correction half the time). An empty file is the identity.

**Applying.** With `W × H` the upright source picture and `c` its center, the stabilized picture shows at each point `p` of the same rectangle the source pixel at

```
source(p) = c + R(−rotation) · (p − c − (tx · W, ty · H)) / (zoom · scale)
```

`zoom` guarantees `source(p)` is inside the picture, so no border is ever filled. Crop, flips, transform, keyframes, filters, effects and transitions then treat the stabilized picture as they treated the source.

### Smoothing (`stabilization-smoothing.ts`: `stabilizationOf(track, strength)`, `stabilizationSteps`)

O(n) per channel (`dx`, `dy`, `rotation`, `ln scale`), each with its own window:

1. **Shots.** A sample flagged `cut` starts a new shot when it is confident or both its neighbours are (an unestimated cut frame is normal; a run of unestimated frames is a whip pan, a gap). So does the first confident sample after more than 0.5 s without one. Inside a shot, a sample under `MIN_MOTION_CONFIDENCE` **holds the previous step** (a pan keeps panning) instead of counting as still. A confident sample with `|dx|` or `|dy| > 0.25`, `|rotation| > 0.35` or `|ln scale| > 0.25` is a cut too; so is an isolated spike: its size (the largest of the four) is over 0.03 and over 6× the larger of its neighbours' sizes and 0.002 (an analyzer glitch in a still shot). A cut starts a new shot and its own step counts as the identity. **Each shot is smoothed on its own**, so motion never bleeds across a cut.
2. The path of a shot is the running sum of its steps.
3. **Velocity-adaptive window** (after Gyroflow). The speed at a sample is the path's change over ±250 ms of real time, per second. The window goes linearly from `smoothingUs(strength)` (150 ms at strength 0, 1 s at 1) when still, down to 0.15 of it at or above 0.25 frame per second (radians per second for rotation, `ln scale` per second for zoom): a deliberate pan is followed within about 0.1 s, slow drift and shake get the long window. The window is turned into a radius in samples with the local mean interval, then a sliding minimum and one box pass (both ±250 ms) make it shrink a little before a pan starts and change smoothly.
4. Smooth with three passes of a box filter of that per-sample radius (near Gaussian, prefix sums), reflecting the path through each end of the shot (`v[−j] = 2·v[0] − v[j]`), so a steady pan stays a steady pan to the first and last frame. When the shot's intervals vary by more than 1% (variable frame rate), the times get the same passes and each smoothed value is moved along the local slope to the frame's own time, so a pan steady in time stays steady.
5. Correction = smoothed − path (`scale = exp` of its channel).
6. `requiredZoom(correction, aspect)`: with corners `(±½, ±½)`, `x = (cornerX − tx) · aspect`, `y = cornerY − ty`, it is the largest over the corners of `max(2·|cos·x + sin·y| / aspect, 2·|cos·y − sin·x|) / scale`. `maxStabilizationZoom(strength)` = `1.04 + 0.11 · strength`.
7. **Zoom target**: the smallest zoom that at most 2% of the samples need more than (a histogram in 1e-4 bins, O(n)), capped by `maxStabilizationZoom`; under 50 samples, the largest need, capped. A single bump or a short violent stretch doesn't raise the zoom of the whole asset: those samples get less correction instead.
8. Where a correction needs more than the target, find by bisection (12 steps) the largest gain in 0–1 that, multiplied into `tx`, `ty`, `rotation` and `ln scale`, fits (a gain below 1 is less smoothing there). If any gain is below 1, replace the gains by a sliding minimum (± the strength window) followed by one box pass with held ends: never above the per-sample gain, and the picture never snaps at the limit.
9. `zoom` = the largest `requiredZoom` of the final rounded corrections, at least 1, rounded up to 1e-4.

Smoothing and zoom cover the **whole asset**, not the clip's trimmed range: trimming or splitting never changes the picture, both halves of a split match at the cut, and no edit rewrites a file.

`stabilizationSteps` is the same computation as a generator that yields between its O(n) passes (about 25 per track); `stabilizationOf` runs it to the end. Both apps drive the generator with a macrotask between steps, so the JS thread never blocks for a whole track.

### Engine timeline (`packages/core/src/engine.ts`)

`ENGINE_SCHEMA_VERSION` goes from 6 to 7 and `EngineSegment` gains `stabilize: { uri: string } | null` (`EngineStabilize`).

- `toEngineTimeline(project, previewUris = {}, stabilizationUris = {})` sets it to `stabilizationUris[stabilizationKey(mediaAsset.id, strength)]` (`file://` on mobile, the OPFS path on the web), or `null` when the clip isn't stabilized, plays a photo or its file isn't ready: a clip plays unstabilized until its analysis finishes.
- `toExportRequest(project, settings, stabilizationUris = {})` passes the same map, so export renders the same transform on the originals; the files are resolution independent.
- A reference, not samples: ten minutes at 60 fps is 36,000 samples (≈ 1.5 MB) and mobile serializes the timeline on every preview render.
- Engines parse the file once per URI, off the render thread; a missing or invalid file renders the clip unstabilized.

### App state (`apps/*/src/editor/stabilize/stabilize-store.ts`, the same logic twice)

- A `StabilizationState` store (zustand `useStabilization` / TanStack `stabilizationStore`) and a progress value per asset id (a Reanimated mutable on mobile, a store on the web).
- `ensureStabilization(project)`, called from the editor store's subscription when `project.clips` changes (next to `ensureProxies` / `ensureMedia`), remembers the project and the wanted asset ids, cancels by key any analysis nobody wants, drops the cached tracks nobody wants, and for each target not ready, not in flight and not unavailable: adopts its stabilization file if it exists; else gets the motion track (from memory, else its file); with a track, smooths it (`stabilizationSteps`, yielding), writes the file and publishes its URI; without one, **analyzes only if the user asked for that asset** (`requested`), else adds the asset to `unanalyzed`. An analysis waits for its proxy before joining the job queue.
- `analyzeStabilization(assetId)`: the user asked. Adds it to `requested`, removes it from `unavailable` and `unanalyzed`, and runs `ensureStabilization` with the remembered project. The panel calls it before an edit that turns a level on or changes it and from its Analyze and Try again buttons; export calls it for Wait.
- Decoded tracks stay in memory per wanted asset, so changing the level only smooths again; each level's stabilization file is cached on disk.
- A cancelled analysis (`ERR_MOTION_CANCELLED` on mobile, an `AbortError` on the web, or a queued job that found its asset unwanted) is not a failure: if the asset is wanted again by the time it settles, it is retried, else nothing changes. Any other failure marks the asset `unavailable` if it is still wanted. This is what makes turning a clip off and on during an analysis safe.
- When the app returns to the foreground (mobile `AppState` `active`, web `visibilitychange` to visible), wanted `unavailable` assets are retried.
- Leaving the editor cancels every analysis and forgets `requested` and the cached tracks: coming back shows `needsAnalysis` for what didn't finish.
- The store never imports the editor store (cycles).
- The preview passes `uris` as the third argument of `toEngineTimeline` (mobile adopts new URIs only while paused, like proxy URIs); export passes them to `toExportRequest`.

### UI

Tool `clip.stabilize`, scope `clip`, order 530, a panel. Mobile symbol `{ ios: 'level', android: 'video_stable', web: 'video_stable' }`; web icon `~icons/material-symbols/video-stable`, no shortcut. `isEnabled`: the selected clip passes `canStabilize`.

Panel, the same on both:

- A four-stop stepped slider (the UI kit's `SteppedSlider` on both), its labels under the stops: None, Minimal crop (`low`, 0.3), Recommended (`medium`, 0.6), Most stable (`high`, 1). It commits when it settles on a stop, never per drag frame: settling on a level calls `analyzeStabilization`, then one `edit(setClipStabilization(…))`; None only edits.
- One status line from `stabilizationStatus` (`hint` when off), a polite live region. `needsAnalysis` adds an Analyze button and `unavailable` a Try again button, both calling `analyzeStabilization`. No badge on the clip: the timeline is one Skia picture and the panel already says it.
- While analyzing, a 4 px progress bar: on mobile an `Animated.View` scaled by the mutable (no React render per tick), on the web a `role='progressbar'` with the percent.
- Mobile: UI kit only, colors from `createStyles`, under 170 dp. Add `'stabilize'` to `LOOK_KEYS` in `session/describe-change.ts`.

Strings (en / es), a `stabilize` section before `cutout` in `packages/i18n/src/en-visual.ts` and `es-visual.ts`:

- `title`: Stabilize / Estabilizar
- `off`: None / Ninguna
- `levels.low`, `medium`, `high`: Minimal crop, Recommended, Most stable / Recorte mínimo, Recomendada, Más estable
- `analyzing`: Analyzing motion… / Analizando el movimiento…
- `ready`: Stabilized / Estabilizado
- `unavailable`: This video can't be stabilized / Este video no se puede estabilizar
- `needsAnalysis`: This video's motion hasn't been analyzed / Falta analizar el movimiento de este video
- `analyze`: Analyze / Analizar; `retry`: Try again / Reintentar
- `pendingTitle`: Stabilization isn't finished / La estabilización no ha terminado; `pendingMessage(count)`: how many clips would export unstabilized; `wait`: Wait / Esperar; `exportAnyway`: Export anyway / Exportar igual; `waiting`: Waiting for stabilization… / Esperando la estabilización…
- `hint`: Crops the picture a little to steady it. / Recorta un poco la imagen para estabilizarla.

**Export.** If `pendingStabilizations` isn't empty when the user starts an export, both apps ask first: Cancel, Export anyway (those clips export unstabilized) or Wait (calls `analyzeStabilization` for each pending asset, shows `waiting` with Cancel, and starts the export once every target is `ready` or `unavailable`).

## Why

- Estimating motion per frame is far over the playback budget; a cached correction costs one matrix.
- Smoothing lives in `core` so platforms can't drift; engines only read numbers.
- Analysis is strength-free: changing the level reruns only the O(n) smoothing.
- Platform frameworks only (ADR 1): Vision on iOS, our own estimator on Android and the web. No OpenCV, no FFmpeg `vidstab`.
- A similarity, not a homography: reliable at low resolution, and it can't shear the picture when wrong.

## Performance budgets

In [the engines file](0011-stabilization-engines.md#performance-budgets), with the smoothing measurements.

## Consequences

- A stabilized clip loses up to 15% of its picture; rolling-shutter wobble is not corrected. A `.trimo` archive doesn't carry the caches.
- The preview plays unstabilized until the analysis ends; export asks first (see Export).
- A project opened without its caches (an imported archive, a reinstall, cleared proxies) shows `needsAnalysis` and plays unstabilized until the user taps Analyze.
