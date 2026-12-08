# 11. Stabilization is analyzed once and rendered as a transform

Status: planned. [Work packages](#work-packages) says who builds what.

## Decision

Stabilizing a clip ("Estabilizar") has three parts:

1. **Analysis** (each engine, once per video asset): estimate how the picture moves between frames and save it as a **motion track**, a JSON file next to the proxy.
2. **Smoothing** (`packages/core`, pure TypeScript): turn a motion track and a strength into a **stabilization file**: one corrective transform per analyzed frame plus one zoom.
3. **Rendering** (each engine): the engine timeline points at the stabilization file; the engine interpolates it at the frame's source time inside the pass that already frames the clip.

Both files are caches, like proxies ([ADR 3](0003-proxy-media.md)): keyed by asset, never in the project file.

### Project model (`packages/core/src/project.ts`, `stabilize.ts`)

- `Clip.stabilize: Schema.optionalKey(Schema.NullOr(ClipStabilize))`, `ClipStabilize = { strength: Unit }`. An optional key, like `effect` and `lut`: older files decode unchanged and `PROJECT_VERSION` stays at 2. No migration.
- `STABILIZE_LEVELS = { low: 0.3, medium: 0.6, high: 1 }`, `STABILIZE_LEVEL_NAMES`, `stabilizeLevelOf(clip)` (nearest level, `null` when off).
- `stabilizedAsset(project, clip)`: the video asset the engine plays for the clip, i.e. the reversed asset when `clip.reversed` resolves, else `clip.assetId`; `undefined` for photos. A reversed file is its own asset and gets its own analysis.
- `canStabilize(project, clip)`; `setClipStabilization(project, clipId, strength | null)`: clamps to 0–1, rounds to hundredths, `0`/`null` stores `null`, returns the same project when nothing changes or the clip plays no video.
- `stabilizationKey(assetId, strength)` = `` `${assetId}.stab-${Math.round(strength * 100)}` ``; `motionTrackKey(assetId)` = `` `${assetId}.motion` ``.
- `stabilizationTarget(project, clip)` → `{ asset, strength, key } | undefined`; `stabilizationTargets(project)`: the targets of every clip, unique by key.
- `StabilizationState = { uris: Record<key, uri>; unavailable: assetId[] }` and `stabilizationStatus(state, target)` → `'off'` (no target), `'ready'` (key in `uris`), `'unavailable'` (asset listed) or `'analyzing'`. Both apps keep this state and the panels read only this function.
- Splitting keeps `stabilize` on both halves; moving a clip to an overlay drops it.

### Files

Under `<documents>/proxies/` on mobile and `proxies/` in OPFS on the web: the motion track is `<assetId>.motion.json`, a stabilization `<assetId>.stab-<strength × 100>.json`.

Deleting an asset's media deletes every file in `proxies/` whose name starts with `<assetId>.`. Writers write a temporary file, then rename it.

### Motion track, version 1 (`motion-track.ts`: `MotionTrack`, `decodeMotionTrack(json) → MotionTrack | null`)

```json
{ "version": 1, "width": 320, "height": 180, "timesUs": [0, 33333, 66667],
  "dx": [0, -0.0021, 0.0004], "dy": [0, 0.0009, -0.0012],
  "rotation": [0, 0.0006, -0.0002], "scale": [1, 1.0003, 0.9998] }
```

- `width`, `height`: size of the analyzed frames, upright (rotation metadata applied). Only the ratio is used.
- `timesUs`: presentation time of each analyzed frame in the media's own timeline (the clock of `EngineSegment.inUs`/`outUs`), integer µs, strictly ascending.
- Sample `i` is how the scene moved in the picture from analyzed frame `i − 1` to frame `i`; sample `0` is `0, 0, 0, 1`. With `c` the frame center, a point at `p` (pixels, origin top left, y down) in frame `i − 1` is in frame `i` at

  ```
  p' = c + scale · R(rotation) · (p − c) + (dx · width, dy · height)      R(a) = [cos a, −sin a; sin a, cos a]
  ```

  `dx`, `dy` are fractions of width and height; `rotation` is radians, positive clockwise on screen; `scale > 1` when the picture grows. Camera pans right → `dx < 0`.
- All arrays have the same length, values are finite, `scale > 0`. A frame that can't be estimated (flat wall, cut) is the identity. A file that fails the Effect `Schema` is treated as missing and analyzed again.

Analyzer rules, identical on every platform:

- Read the proxy when it exists, else the original, with the platform decoder ([ADR 1](0001-platform-codecs.md)), at most 320 px on the long side (`MOTION_ANALYSIS_SIZE`).
- Analyze the first frame, then each frame at least 30,000 µs after the last analyzed one (`MOTION_SAMPLE_INTERVAL_US`): every frame up to 30 fps, every other at 60.
- Keep only the previous and the current frame.

### Stabilization file, version 1 (`stabilization.ts`: `Stabilization`, `encodeStabilization`, `decodeStabilization`)

```json
{ "version": 1, "zoom": 1.0731, "timesUs": [0, 33333], "tx": [0.0012, 0.0031], "ty": [-0.0004, -0.0011], "rotation": [0.0001, -0.0004], "scale": [1, 0.9998] }
```

`timesUs` are the track's. `tx`, `ty` (fractions of the source's width and height), `rotation` (radians, clockwise positive) and `scale` are the correction for the frame at that time; `zoom ≥ 1` is one number for the file. Values are rounded to 1e-5 (`rotation` 1e-6, `zoom` up to 1e-4).

**Sampling** (`sampleStabilization(file, timeUs) → { tx, ty, rotation, scale }`, mirrored in Swift and Kotlin). `timeUs` is the frame's time in the media, not timeline time, so speed and trims need nothing special. Before the first time use the first sample, after the last the last, otherwise interpolate the four values linearly between the two neighbours (binary search). An empty file is the identity.

**Applying.** With `W × H` the upright source picture and `c` its center, the stabilized picture shows at each point `p` of the same rectangle the source pixel at

```
source(p) = c + R(−rotation) · (p − c − (tx · W, ty · H)) / (zoom · scale)
```

`zoom` guarantees `source(p)` is inside the picture, so no border is ever filled. Crop, flips, transform, keyframes, filters, effects and transitions then treat the stabilized picture as they treated the source.

### Smoothing (`stabilizationOf(track, strength) → Stabilization`)

1. A sample with `|dx|` or `|dy| > 0.25`, `|rotation| > 0.35` or `|ln scale| > 0.25` is a cut, not camera motion: all four channels count as the identity.
2. The path is the running sum of `dx`, `dy`, `rotation` and `ln scale`.
3. Smooth each path with three passes of a box filter (near Gaussian, O(n)). Radius in samples = `smoothingUs(strength)` over the mean sample interval, at least 1, at most `n − 1`; `smoothingUs` goes linearly from 150,000 (strength 0) to 1,000,000 (strength 1). Past the ends the path is reflected through the end point (`v[−j] = 2·v[0] − v[j]`), so a steady pan stays a steady pan up to the first and last frame.
4. Correction = smoothed − path (`scale = exp` of its channel).
5. `requiredZoom(correction, aspect)`: with corners `(±½, ±½)`, `x = (cornerX − tx) · aspect`, `y = cornerY − ty`, it is the largest over the corners of `max(2·|cos·x + sin·y| / aspect, 2·|cos·y − sin·x|) / scale`. `maxStabilizationZoom(strength)` = `1.04 + 0.11 · strength`.
6. Where a correction needs more than the cap, find by bisection (12 steps) the largest gain in 0–1 that, multiplied into `tx`, `ty`, `rotation` and `ln scale`, fits. If any gain is below 1, replace the gains by a sliding minimum (± radius) followed by one box pass with held ends: still never above the per-sample gain, and the picture never snaps at the limit.
7. `zoom` = the largest `requiredZoom` of the final rounded corrections, at least 1, rounded up to 1e-4: the minimal uniform zoom, not the cap.

Smoothing and zoom cover the **whole asset**, not the clip's trimmed range: trimming or splitting never changes the picture, both halves of a split match at the cut, and no edit rewrites a file. The price: one violent stretch raises the zoom of every clip cut from that source, up to the cap.

### Engine timeline (`packages/core/src/engine.ts`)

`ENGINE_SCHEMA_VERSION` goes from 6 to 7 and `EngineSegment` gains `stabilize: { uri: string } | null` (`EngineStabilize`).

- `toEngineTimeline(project, previewUris = {}, stabilizationUris = {})` sets it to `stabilizationUris[stabilizationKey(mediaAsset.id, strength)]` (`file://` on mobile, the OPFS path on the web), or `null` when the clip isn't stabilized, plays a photo or its file isn't ready: a clip plays unstabilized until its analysis finishes.
- `toExportRequest(project, settings, stabilizationUris = {})` passes the same map, so export renders the same transform on the originals; the files are resolution independent.
- A reference, not samples: ten minutes is 18,000 samples (≈ 700 KB) and mobile serializes the timeline on every preview render.
- Engines parse the file once per URI, off the render thread; a missing or invalid file renders the clip unstabilized.

### Platform APIs

Native, `TrimoEngine` (`modules/trimo-engine/src/index.ts`):

```ts
analyzeMotion?(uri: string, key: string, outputUri: string): Promise<string>
cancelMotionAnalysis?(): Promise<void>
onMotionProgress: (event: MotionProgressEvent) => void   // { key: string; progress: number }
```

- `uri`: the media to read. `key`: `motionTrackKey(assetId)`, echoed in every event. `outputUri`: where the track is written; the promise resolves with it.
- `progress` 0–1, at most ten events a second. Rejects with code `ERR_MOTION_CANCELLED` when cancelled, `ERR_MOTION_FAILED` otherwise.
- One job at a time, queued in JavaScript by `backgroundJobs`.
- Optional until both platforms ship them. `motionAnalysisAvailable = typeof TrimoEngine.analyzeMotion === 'function'`; the listener is added only when true.

Web, exported by `@trimo/web-engine`:

```ts
analyzeMotion(options: { assetId: string; source: Blob; signal?: AbortSignal; onProgress?: (progress: number) => void }): Promise<void>
```

It writes `proxies/<assetId>.motion.json` in OPFS and rejects with the signal's reason when aborted. `apps/web/src/editor/stabilize/motion-analyzer.ts` exports `motionAnalyzer: MotionAnalyzer | null` (the same signature), `null` until the web engine has it.

### App state (`apps/*/src/editor/stabilize/stabilize-store.ts`, the same logic twice)

- A `StabilizationState` store (zustand `useStabilization` / TanStack `stabilizationStore`) and a progress value per asset id (a Reanimated mutable on mobile, a store on the web).
- `ensureStabilization(project)`, called from the editor store's subscription when `project.clips` changes (next to `ensureProxies` / `ensureMedia`): remember the wanted asset ids, cancel a running analysis nobody wants, and for each target not ready, not in flight and not unavailable: adopt the stabilization file if it exists; else read the motion track (analyzing when missing or invalid, one promise per asset), run `stabilizationOf`, write the file, publish its URI. A failure marks the asset unavailable only if it is still wanted.
- `retryStabilization(assetId)` clears `unavailable`; the panel calls it before each edit. The store never imports the editor store (cycles).
- The preview passes `uris` as the third argument of `toEngineTimeline` (mobile adopts new URIs only while paused, like proxy URIs); export passes them to `toExportRequest`.

### UI

Tool `clip.stabilize`, scope `clip`, order 530, a panel. Mobile symbol `{ ios: 'level', android: 'video_stable', web: 'video_stable' }`; web icon `~icons/material-symbols/video-stable`, no shortcut. `isEnabled`: the selected clip passes `canStabilize`. `isVisible`: the platform has an analyzer, so `main` never shows a dead tool.

Panel, the same on both:

- A single-choice `ToggleGroup`: Off, Suave, Normal, Fuerte. A press calls `retryStabilization`, then one `edit(setClipStabilization(…))`.
- One status line from `stabilizationStatus` (`hint` when off), a polite live region.
- While analyzing, a 4 px progress bar: on mobile an `Animated.View` scaled by the mutable (no React render per tick), on the web a `role='progressbar'` with the percent.
- Mobile: UI kit only, colors from `createStyles`, under 170 dp. Add `'stabilize'` to `LOOK_KEYS` in `session/describe-change.ts`.

Strings (en / es), a `stabilize` section before `cutout` in `packages/i18n/src/en-visual.ts` and `es-visual.ts`:

- `title`: Stabilize / Estabilizar
- `off`: Off / No
- `levels.low`, `medium`, `high`: Light, Normal, Strong / Suave, Normal, Fuerte
- `analyzing`: Analyzing motion… / Analizando el movimiento…
- `ready`: Stabilized / Estabilizado
- `unavailable`: This video can't be stabilized / Este video no se puede estabilizar
- `hint`: Crops the picture a little to steady it. / Recorta un poco la imagen para estabilizarla.

## Why

- Estimating motion per frame is far over the playback budget; a cached correction costs one matrix.
- Smoothing lives in `core` so platforms can't drift; engines only read numbers.
- Analysis is strength-free: changing the level reruns only the O(n) smoothing.
- Platform frameworks only (ADR 1): Vision on iOS, our own estimator on Android and the web. No OpenCV, no FFmpeg `vidstab`.
- A similarity, not a homography: reliable at low resolution, and it can't shear the picture when wrong.

## Performance budgets

On the low device of [`docs/performance.md`](../performance.md):

| What | Budget |
| --- | --- |
| Analysis speed | At least 2× real time on the proxy: a 60 s clip in under 30 s |
| Analysis memory | Under 50 MB over the editor's footprint |
| Editing during analysis | Every budget in `docs/performance.md` holds: one background job, low thread priority, only progress events on the JS thread |
| Preview and export | No extra decode and no extra render pass: the correction multiplies into the matrix or texture coordinates of the framing pass |
| Per frame | One binary search and an interpolation per stabilized clip, no allocation; the timeline carries one URI per segment |
| Smoothing in JavaScript | Once per asset and level, never during a gesture. A prototype smoothed a ten-minute track in about 40 ms with Bun on a desktop; over 100 ms on the low device, move it off the JS thread |

## Consequences

- A stabilized clip loses up to 15% of its picture; rolling-shutter wobble is not corrected. A `.trimo` archive doesn't carry the caches.
- The preview plays unstabilized until the analysis ends, and an export started before then exports that clip unstabilized. Making export wait is a follow-up.

## Test plan

- `core` (`bun:test`, no mocks): `motion-track.test.ts` (a track, an empty one; rejects another version, misaligned arrays, non-ascending times, `scale ≤ 0`, bad JSON). `stabilization.test.ts`: `requiredZoom` (identity is 1; `tx = 0.05` needs 1.1 at any aspect; a quarter turn at 16:9 needs 16/9); a still shot gives zeros and zoom 1; a steady pan gives `|tx| < 1e-4` including the edges; shake over a pan loses 90% of its second differences; strength 1 is smoother than 0.3; a violent track stays under `maxStabilizationZoom + 1e-3` and every sampled correction fits the zoom; a gentle shake zooms well under the cap; a 0.6 step is ignored as a cut; zero and one sample; sampling at, between and outside samples; file round trip (no `-0`). `stabilize.test.ts`: every operation, split, save/load, an old file without the key, reversed clips, `stabilizationStatus`. `engine.test.ts`: schema 7, `stabilize: null` by default, the URI when ready, `null` for photos, the reversed asset's key. `export.test.ts`: the map reaches the request.
- Apps: `bun run test`, lint and typecheck in both apps (they catch a store import cycle).
- Engines: one shared fixture, a track with `dx = 0.01` on odd samples and `−0.01` on even ones, must render steady. Web: a golden frame for a fixed correction. Mobile: an e2e flow that stabilizes a seeded clip, waits for "Stabilized" and compares two `preview` screenshots. Web: a `visual-tools.e2e.ts` flow that sets a level and reads `clip.stabilize`.
- Each analyzer: a synthetic clip panned a known distance per frame comes back within 5%, with the documented signs.

## Work packages

**F** (foundation) blocks the rest; **A**, **I** and **W** then run in parallel on disjoint files, except the shared lines below. F ships as a three-layer GitHub stack, as effects did (#286–#288).

**F1 · `feat(core)`**: `packages/core/src/project.ts`, new `motion-track.ts`, `stabilization.ts`, `stabilize.ts` and their tests, `index.ts`, the i18n files. Done when the `core` tests above pass and no fixture or `PROJECT_VERSION` changed.

**F2 · `feat(engine)`**: `core/src/engine.ts`, `export.ts` and tests; `packages/web-engine/src/engine.worker.ts` (`SCHEMA_VERSION = 7`); `android/…/EngineTimeline.kt` (`data class EngineStabilize(val uri: String)`, `EngineSegment.stabilize`, parsed with `optJSONObject("stabilize")`, `SCHEMA_VERSION = 7`) and `Live.kt` (`stabilize = null` in the segment skeleton so a new URI doesn't rebuild the player yet); `ios/TimelineComposition.swift` (`struct TimelineStabilize: Decodable, Equatable { let uri: String }`, `TimelineSegment.stabilize: TimelineStabilize?`, `schemaVersion = 7`). Done when every engine accepts a schema 7 timeline and renders as before, and the `native` workflow is green.

**F3 · `feat` UI**: the optional members in `modules/trimo-engine/src/index.ts` and `MotionProgressEvent` in `trimo-engine.types.ts`; `apps/mobile/src/editor/stabilize/{stabilize-store.ts,stabilize-panel.tsx,tools.ts}`, `tools/registry.ts`, `editor-store.ts`, `preview.tsx`, `export/use-export.ts`, `session/describe-change.ts`, `lib/media-cleanup.ts`; `apps/web/src/editor/stabilize/{motion-analyzer.ts,stabilize-store.ts,stabilize-panel.tsx,tools.ts}`, `tools/registry.ts`, `editor-session.ts`, `preview-surface.ts`, `editor-page.tsx` (abort analyses on leave), `export/export-job.ts`, `projects/project-storage.ts`; the `clip` order band in `docs/editor-tools.md`. Done when the tool is hidden on both platforms (no analyzer yet), a hand-written motion track in `proxies/` turns a stabilized clip `ready` and puts its URI in the timeline, and the mobile view passed the two skill reviews in AGENTS.md.

**A · Android** (`modules/trimo-engine/android`), after F: (1) `MotionAnalyzer.kt` plus `analyzeMotion`, `cancelMotionAnalysis` and `onMotionProgress` in `TrimoEngineModule.kt`: decode to a 320 px surface, estimate the similarity between consecutive frames on the GPU or in Kotlin; (2) load the file behind `EngineSegment.stabilize`, keep it out of the skeleton but live, and apply the sampled correction in `FramingEffect`'s matrix, in the player and in `TimelineExporter`. Done when the tool appears on Android, the budgets hold on a low device, the fixture renders steady in preview and export, and the e2e flow passes.

**I · iOS** (`modules/trimo-engine/ios`), after F: (1) `MotionAnalyzer.swift` plus the three module members: `AVAssetReader` frames at 320 px into `VNTranslationalImageRegistrationRequest` (or the homographic request reduced to a similarity), converted to this ADR's signs; (2) carry `TimelineSegment.stabilize` into `VideoPlacement` and transform the upright image in `VideoLayer` before framing, in preview and export. Done when the tool appears on iOS, the `native` iOS job compiles and the fixture renders steady.

**W · Web**, after F: (1) `packages/web-engine/src/motion/` (worker, WebCodecs decode, WebGPU or wasm estimator, the derived-job queue) exporting `analyzeMotion`; (2) point `motionAnalyzer` at it; (3) read `segment.stabilize.uri` from OPFS in the engine and export workers, sample with `core`'s `sampleStabilization` and apply it in the framing pass of `compose/`, with a golden frame; update `docs/perf/web-engine-compose.md`. Done when the tool appears on the web, the golden and e2e flows pass and the preview budgets hold.

Shared lines: when A and I have both landed, make `analyzeMotion` and `cancelMotionAnalysis` required in `index.ts` (whichever lands second). A, I and W each add a "How the engines render it" entry to this ADR.
