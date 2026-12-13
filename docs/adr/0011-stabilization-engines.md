# 11. Stabilization: platform APIs, work packages and engines

Part of [ADR 11](0011-stabilization.md), split out to keep it under the file size limit.

## Platform APIs

Native, `TrimoEngine` (`modules/trimo-engine/src/index.ts`):

```ts
analyzeMotion(uri: string, key: string, outputUri: string): Promise<string>
cancelMotionAnalysis(key: string): Promise<void>
onMotionProgress: (event: MotionProgressEvent) => void   // { key: string; progress: number }
```

- `uri`: the media to read. `key`: `motionTrackKey(assetId, MOTION_ESTIMATOR)`, echoed in every event; `MOTION_ESTIMATOR` (`apps/mobile/src/editor/stabilize/motion-estimator.ts`) is `vision1` on iOS and `android4` on Android. `PROXY_MAX_FRAME_RATE` there is 30 on Android, whose proxies drop frames above it: the store reads the original's frame rate (`exportCapabilities([uri]).maxFrameRate`, `analyzesProxy` in `motion-source.ts`) and analyzes the original above it, else the proxy. `outputUri`: where the track is written; the promise resolves with it.
- `cancelMotionAnalysis(key)` cancels the job for that key only, if it is the one running; a call for another key does nothing.
- `progress` 0–1, at most ten events a second. Rejects with code `ERR_MOTION_CANCELLED` when cancelled (including a cancellation noticed between frames), `ERR_MOTION_FAILED` otherwise (including a second job while one runs). JavaScript retries a cancelled job if its asset is wanted again (ADR 11, App state).
- Writes `outputUri` through a temporary file named `<output file name>.<uuid>.tmp` in the same folder, replaced atomically.
- One job at a time, queued in JavaScript by `backgroundJobs`.

Web, exported by `@trimo/web-engine`:

```ts
analyzeMotion(options: { key: string; source: Blob; signal?: AbortSignal; onProgress?: (progress: number) => void }): Promise<void>
```

`key` is `motionTrackKey(assetId, motionEstimator)` from the store, so the engine never builds a versioned name. It writes `proxies/<key>.json` (`a1.motion3-web3.json`) in OPFS, through `proxies/<key>.<uuid>.part` (leftovers of a killed tab are removed when the next analysis of that key starts), and rejects with the signal's reason (an `AbortError`) when aborted. `apps/web/src/editor/stabilize/motion-analyzer.ts` exports `motionAnalyzer: MotionAnalyzer | null`, which loads the engine lazily, and `motionEstimator` (`web3`), bumped whenever `web-engine/src/motion/` measures differently.

## Work packages

**F** (foundation) blocks the rest; **A**, **I** and **W** then run in parallel on disjoint files, except the shared lines below. F ships as a three-layer GitHub stack, as effects did (#286–#288).

**F1 · `feat(core)`**: `packages/core/src/project.ts`, new `motion-track.ts`, `stabilization.ts`, `stabilization-smoothing.ts`, `stabilize.ts` and their tests, `index.ts`, the i18n files. Done when the `core` tests above pass and no fixture or `PROJECT_VERSION` changed.

**F2 · `feat(engine)`**: `core/src/engine.ts`, `export.ts` and tests; `packages/web-engine/src/engine.worker.ts` (`SCHEMA_VERSION = 7`); `android/…/EngineTimeline.kt` (`data class EngineStabilize(val uri: String)`, `EngineSegment.stabilize`, parsed with `optJSONObject("stabilize")`, `SCHEMA_VERSION = 7`) and `Live.kt` (`stabilize = null` in the segment skeleton so a new URI doesn't rebuild the player yet); `ios/TimelineComposition.swift` (`struct TimelineStabilize: Decodable, Equatable { let uri: String }`, `TimelineSegment.stabilize: TimelineStabilize?`, `schemaVersion = 7`). Done when every engine accepts a schema 7 timeline and renders as before, and the `native` workflow is green.

**F3 · `feat` UI**: the optional members in `modules/trimo-engine/src/index.ts` and `MotionProgressEvent` in `trimo-engine.types.ts`; `apps/mobile/src/editor/stabilize/{stabilize-store.ts,stabilize-panel.tsx,tools.ts}`, `tools/registry.ts`, `editor-store.ts`, `preview.tsx`, `export/use-export.ts`, `session/describe-change.ts`, `lib/media-cleanup.ts`; `apps/web/src/editor/stabilize/{motion-analyzer.ts,stabilize-store.ts,stabilize-panel.tsx,tools.ts}`, `tools/registry.ts`, `editor-session.ts`, `preview-surface.ts`, `editor-page.tsx` (abort analyses on leave), `export/export-job.ts`, `projects/project-storage.ts`; the `clip` order band in `docs/editor-tools.md`. Done when the tool is hidden on both platforms (no analyzer yet), a hand-written motion track in `proxies/` turns a stabilized clip `ready` and puts its URI in the timeline, and the mobile view passed the two skill reviews in AGENTS.md.

**A · Android** (`modules/trimo-engine/android`), after F: (1) `MotionAnalyzer.kt` plus `analyzeMotion`, `cancelMotionAnalysis` and `onMotionProgress` in `TrimoEngineModule.kt`: decode to a 320 px surface, estimate the similarity between consecutive frames on the GPU or in Kotlin; (2) load the file behind `EngineSegment.stabilize`, keep it out of the skeleton but live, and apply the sampled correction in `FramingEffect`'s matrix, in the player and in `TimelineExporter`. Done when the tool appears on Android, the budgets hold on a low device, the fixture renders steady in preview and export, and the e2e flow passes.

**I · iOS** (`modules/trimo-engine/ios`), after F: (1) `MotionAnalyzer.swift` plus the three module members: `AVAssetReader` frames at 320 px into `VNTranslationalImageRegistrationRequest` (or the homographic request reduced to a similarity), converted to this ADR's signs; (2) carry `TimelineSegment.stabilize` into `VideoPlacement` and transform the upright image in `VideoLayer` before framing, in preview and export. Done when the tool appears on iOS, the `native` iOS job compiles and the fixture renders steady.

**W · Web**, after F: (1) `packages/web-engine/src/motion/` (worker, WebCodecs decode, WebGPU or wasm estimator, the derived-job queue) exporting `analyzeMotion`; (2) point `motionAnalyzer` at it; (3) read `segment.stabilize.uri` from OPFS in the engine and export workers, sample with `core`'s `sampleStabilization` and apply it in the framing pass of `compose/`, with a golden frame; update `docs/perf/web-engine-compose.md`. Done when the tool appears on the web, the golden and e2e flows pass and the preview budgets hold.

Shared lines: when A and I have both landed, make `analyzeMotion` and `cancelMotionAnalysis` required in `index.ts` (whichever lands second). A, I and W each add an entry to [How the engines render it](#how-the-engines-render-it).

## Performance budgets

On the low device of [`docs/performance.md`](../performance.md):

| What | Budget |
| --- | --- |
| Analysis speed | At least 2× real time on the proxy: a 60 s clip in under 30 s ([measured](0011-stabilization-estimator.md)) |
| Analysis memory | Under 50 MB over the editor's footprint |
| Editing during analysis | Every budget in `docs/performance.md` holds: one background job, low thread priority, only progress events on the JS thread |
| Preview and export | No extra decode and no extra render pass: the correction multiplies into the matrix or texture coordinates of the framing pass |
| Per frame | One binary search per stabilized clip, no allocation; the timeline carries one URI per segment |
| Smoothing in JavaScript | Once per asset and level, never during a gesture, no step over 100 ms on the low device |

Smoothing, measured with Bun with the JIT off (`BUN_JSC_useJIT=0`, an interpreter, like Hermes) on a loaded desktop, a random track at strength 0.6. Decoding checks each array once instead of each number: about 20× cheaper than before.

| Track | Decode | Smoothing, total | Longest step |
| --- | --- | --- | --- |
| 1 min at 60 fps (3,600 samples) | 2 ms | 100–120 ms | 10–13 ms |
| 10 min at 60 fps (36,000 samples) | 16–22 ms | 810–970 ms | 48–91 ms |

The window ladder ([smoothing](0011-stabilization-smoothing.md)) costs about 2.5× the single-window smoothing in total (it was 30–34 ms and 320 ms on the same machine), spread over more steps, so the longest step is about what it was (5–10 ms and 60–78 ms).

Counting the low device as 3–4× slower, no step reaches 100 ms below about three minutes of 60 fps footage; a ten-minute 60 fps take can block the JS thread for about 200 ms per step. If that shows up, yield inside the passes or move smoothing to a worklet runtime.

## Test plan

- `core` (`bun:test`, no mocks):
  - `motion-track.test.ts`: a track and an empty one; rejects another version, a track without `confidence` or `cut`, a confidence outside 0–1, a non-boolean cut, misaligned arrays, non-ascending, negative or fractional times, a non-number sample, `scale ≤ 0` and bad JSON; the key carries the version.
  - `stabilization.test.ts`: `requiredZoom` (identity is 1; `tx = 0.05` needs 1.1 at any aspect; a quarter turn at 16:9 needs 16/9); sampling holds the last sample at or before the frame (with the tolerance), never mixes two, and holds the ends; file round trip (no `-0`), another version, a zoom below 1.
  - `stabilization-smoothing.test.ts`: a still shot gives zeros and zoom 1; a steady pan gives `|tx| < 1e-4` including the edges, and `< 2e-4` at a jittered or a dropping frame rate; shake over a pan loses 90% of its second differences; strength 1 is smoother than 0.3; a violent track stays under `maxStabilizationZoom + 1e-3` and every sampled correction fits the zoom; a gentle shake zooms well under the cap; a 0.6 step is a cut.
  - The review's probes: a pan, a cut and a still shot don't bleed (`|tx| < 1e-4`, zoom < 1.005); one 0.12 garbage step in a still clip gives zoom 1; a 2 s pan between two still shots zooms under 1.07 / 1.05 / 1.03 at strength 1 / 0.6 / 0.3 (the old smoothing hit the 1.15 / 1.106 / 1.073 cap in all four probes); one bump in a 30 s gentle clip adds under 0.006 of zoom.
  - Confidence and cuts: a pan with an unestimated frame every 10 keeps `|tx| < 1e-4`; a flagged cut splits shots; 0.6 s without an estimate splits shots.
  - The sign convention: moving a scene point by the track and then by the rendering formula above removes at least 80% of its jitter, for shake and for rotation alone; flipping the sign of `tx` or of `rotation` fails it.
  - `stabilize.test.ts`: every operation, split, save/load, an old file without the key, reversed clips, `stabilizationStatus` including `needsAnalysis`, `pendingStabilizations`, the keys. `template.test.ts`, `clip-timing.test.ts`: filling a slot and replacing media drop `stabilize`. `engine.test.ts`: schema 7, `stabilize: null` by default, the URI when ready, `null` for photos, the reversed asset's key. `export.test.ts`: the map reaches the request.
- Apps: `bun run test`, lint and typecheck in both apps (they catch a store import cycle). Web e2e: without a motion track a stabilized clip is `needsAnalysis` and nothing is analyzed; a hand-written `<assetId>.motion3-web3.json` turns it ready.
- Engines: one shared fixture, a track with `dx = 0.01` on odd samples and `−0.01` on even ones, must render steady. Web: a golden frame for a fixed correction. Mobile: an e2e flow that stabilizes a seeded clip, waits for "Stabilized" and compares two `preview` screenshots.
- Each analyzer: a synthetic clip panned a known distance per frame comes back within 5%, with the documented signs (the camera pans right → `dx < 0`; the camera turns clockwise → `rotation < 0`). Where CI runs no unit tests for the platform (iOS), the engines file describes the manual check on a phone.

## How the engines render it

Every engine follows ADR 11: analyze every frame up to 60 fps, write `confidence` and `cut` per sample, write the track through a temporary file named after the asset, sample the correction of the frame it shows (the last sample at or before its media time plus its platform tolerance, never an interpolation). Android and web use 2 ms; iOS uses 100 µs. Each engine folds the correction into the transform that already frames the clip.

- **Android** (`modules/trimo-engine/android`): `MotionAnalyzer.kt` decodes the proxy (the original above 30 fps) with `MediaCodec` on one background-priority thread (hardware decoder, the platform software one as a fallback) into a `SurfaceTexture`, and `LumaSurface.kt` draws each analyzed frame upright from `rotation-degrees` into a framebuffer of at most 320 px with a shader that averages enough taps to cover each output pixel and writes luma with 16 bits of precision: no copy of the decoded frame, no `Image` per frame, and any bit depth the decoder renders. With an ES 3.0 context the readback is asynchronous: `glReadPixels` into one of two pixel pack buffers, a `glFlush` so the GPU starts at once, and the frame before it is mapped and measured meanwhile (one frame of latency, drained at the end and before a pause); a synchronous `glReadPixels` stalled 1.4 ms a frame. Where `GL_EXT_YUV_target` exists (ES 3.0 context) the taps read the decoder's Y plane, one per source pixel (at most 12 × 12); converted RGB would mix in half-resolution chroma, which quadrupled the scale noise on a saturated clip. Without it, bilinear taps (one per 2 × 2 source pixels) read luma from RGB. The estimator is the web's: the same Rust crate (`packages/motion-rs`), built for `arm64-v8a` (NEON), `armeabi-v7a` (`thumbv7neon`) and `x86_64` and called through JNI (`NativeMotionEstimator.kt`) with the mapped readback as a direct `ByteBuffer`, which it unpacks into its pyramid. The decoder is configured with `KEY_OPERATING_RATE` at `Short.MAX_VALUE` (as fast as it can; a decoder that refuses it is opened again without) and fed from a second thread (`Feeder`), so queueing input (three binder calls a sample, 2 ms a frame when done between outputs) overlaps the readback and the estimate. The thread sleeps 12 ms per frame while the preview plays; while an export runs it releases its decoder and waits, then seeks back to the last analyzed frame. The track is streamed to `<output name>.<uuid>.tmp` and renamed, inside the job, so a full disk rejects with `ERR_MOTION_FAILED`. `Stabilization.kt` parses the stabilization files of a timeline on a background thread and resolves them into its segments: the preview holds exactly the files of the timeline it shows (a file that failed to parse is read again with the next timeline) and an export reads its own, so any number of stabilized clips keeps its files. The preview applies a timeline only after its files are parsed, and the skeleton ignores `stabilize`, so a new file is a live update, not a new player. `FramingEffect` turns the sample for `inUs + (t − startUs) · speed` into one `mat3` that the composite shader applies after crop and framing (to the picture and the blurred background), in the preview and in `TimelineExporter`. Unit tests (`:trimo-engine:testDebugUnitTest`) cover sampling, the luma mapping and the shader matrix; the estimator's are in `web-engine/src/motion/estimate.test.ts`. Budgets and measurements: [the estimator](0011-stabilization-estimator.md).

- **Web** (`web-engine/src/motion/`, `compose/stabilization.ts`): `analyzeMotion` runs in the derived-job queue (`trimo-media-job` lock), in its own worker, and the store hands it the pending proxy rather than the original when one is being built. Mediabunny decodes with WebCodecs; a frame without rotation metadata whose visible size is a whole multiple of the 320 px analysis size has its luma plane copied straight into wasm memory and box-averaged there; any other frame is drawn upright into a 2D `OffscreenCanvas` and read back. The estimator is Rust compiled to `wasm32` with SIMD128 (`packages/motion-rs`, shared with Android, wrapped by `src/motion/estimate.ts`, allocating nothing per frame): see [the estimator](0011-stabilization-estimator.md). While the preview plays or has just seeked, the worker pauses 40 ms before each frame. A 60 s 720p 30 fps clip analyzes in 2.3 s in Chrome 158 on a desktop (decoding alone takes 1.2 s). The module is 57 KB. `src/motion/motion.wasm` is checked in; `bun run build:motion` rebuilds it with the toolchain pinned in `packages/motion-rs/rust-toolchain.toml`, and CI's `motion-rs` job fails when the checked-in file differs. The compositor reads each `segment.stabilize.uri` once per URI inside `configure` (engine and export workers; export awaits it, preview redraws when it lands), decoding it in a short-lived worker (a ten-minute 60 fps file takes 50–110 ms to validate). It samples the file at the video frame's own timestamp and writes the `source(p)` affine into the framing uniform; `framingShader` and the blurred-backdrop downsample apply it in upright picture space, after the crop clamp and before rotation metadata, so effects and transitions see the stabilized picture. Golden frames cover a crop and flip, a blurred background and a 90° rotated video, and the ±0.01 fixture renders steady.

- **iOS**: `MotionAnalyzer.swift` reads the proxy with `AVAssetReader` at 320 px on its own serial `utility` queue (not the Swift cooperative pool), analyzes every frame at least 9,000 µs after the last analyzed one (every frame up to 60 fps, by real PTS, so VFR is fine), renders it upright into a pooled BGRA buffer and runs `VNHomographicImageRegistrationRequest` targeting the previous frame through one reused `VNSequenceRequestHandler`. The homography moves four points (the frame center ± a quarter of its size), and a least-squares similarity through them (`MotionEstimator.similarity(of:size:)`, a pure function) gives the sample; Vision works in pixels with y up, so `dy` and `rotation` flip sign. A failed registration is the identity with `confidence` 0; rotation or scale changes over 0.05 are identities at confidence 0 and marked as cuts. Track version 3, estimator `vision1`. Values are rounded to 1e-6 (no `-0`). The track is written to `<output name>.<uuid>.tmp` next to it, so it starts with `<assetId>.` and media cleanup removes leftovers, then swapped in with `replaceItemAt`. `cancelMotionAnalysis(key)` cancels only the job with that key; cancellation rejects with `ERR_MOTION_CANCELLED`, everything else (including a busy analyzer) with `ERR_MOTION_FAILED`. `Stabilization.swift` decodes the file in `TimelineCompositionBuilder` (cached by URI, off the render thread) into the clip's `VideoPlacement`; `VideoLayer` takes the frame's media time `in + (t − start) · speed` and holds the sample with the greatest time ≤ that time + 100 µs (the first sample before it), never interpolating, because the compositor shows a whole source frame. The correction is concatenated with the upright transform into one affine (one resample) before filters and framing, so preview, export and transitions all get it.

  Manual check on an iPhone (Swift has no test target in CI): record a clip panning the phone to the right, then one turning it clockwise, stabilize both, and open `proxies/<assetId>.motion3-vision1.json`: the pan must give `dx < 0`, and the turn `rotation < 0` (the scene turns counter-clockwise on screen).
