# Web engine: framing, overlays and transitions

The web compositor (`packages/web-engine/src/compose/`) renders every geometry field of `EngineTimeline` v5 the way the native engines do: main-clip framing (transform, crop, flips, fit into the project canvas, color or blurred background), keyframes with their curves (clip animations arrive as baked keyframes from `toEngineTimeline`), overlays with keyframes, opacity, z-order and blend modes, and the nine transitions of [ADR 5](../adr/0005-transitions.md). Preview and export draw through the same compositor.

A clip with an effect ([ADR 10](../adr/0010-effects.md)) is framed into a canvas-sized texture and drawn by the effect's shader (`compose/effect.ts`): one extra pass for that clip and none for the others. During a transition the effect pass writes the clip's framed texture, so the transition blends clips that already carry their effect.

## Results

A 9 s 1080p project: four clips from the 1920×1080 H.264 fixture joined by `dissolve`, `slideLeft` and `wipe` (1 s each), a blurred background behind a clip scaled to 0.8, and three overlays: a keyframed video, a PNG sticker and a video with the `screen` blend mode. During each transition two main clips and two overlay videos decode at once.

| Measure | Originals | Proxies | Budget |
| --- | ---: | ---: | --- |
| `setTimeline` to first frame (ms) | 286 / 325 | 273 / 290 | Open a project: 500 ms |
| Play to first moving frame (ms) | 57 / 51 | 51 / 57 | Play after click: 150 ms |
| Dropped composition frames, 0.5 s to the end | 0 / 247 | 0 / 247 | None |
| Longest gap between drawn frames (ms) | 25.8 | 25.1 | One display frame plus vsync jitter |
| Render p50 / p99 / max (ms) | 0.62 / 2.18 / 3.58 | 0.48 / 2.02 / 3.39 | |
| Decoded frames held (MiB) | 133.5 | 87.0 | |
| Export, 270 frames 1080p30 | 4.28 s / 4.54 s (≈60 fps, 2.0× realtime) | | |

The two runs in each cell are back to back and were recorded before the stack review fixes. A first run while other heavy jobs ran on the machine (load average 10) dropped 7 frames from the originals and exported at 23 fps; proxies dropped none. Render time is the worker's CPU time to encode and submit a frame, including the external-texture imports.

In the export, reading the four sources took 0.16 s and composing 0.22 s of the 4.6 s; the rest was the H.264 encoder and the offline audio mix.

## Design

- **Scene plan.** `planScene` returns, for a timeline time, the main clips to draw (the outgoing clip first inside a transition, with the progress through the window from the incoming clip's start to the outgoing clip's end) and the overlays in timeline order with their source times. It writes into one reused object, so the worker plans every animation frame without allocating.
- **Keyframes.** `writeTransformAt` from `core` evaluates keyframes and curves into a reused transform, sharing the math with `transformAtOffset`.
- **Framing.** `writeFraming` computes the matrix from canvas to source coordinates (position, scale over the fit into the canvas, clockwise rotation, flips, crop), the crop rectangle, a one-pixel edge for antialiasing and whether the clip covers the canvas. The WGSL pass mixes the clip over the background color or over a blur of the uncropped clip: downscaled to a 180 px long side with a 4×4 box, then a separable 9-tap blur with a step of 0.75 + 2.25 × amount texels, filling the canvas. Opaque video that covers the canvas skips the blur passes. Images can reveal the backdrop through transparent pixels even when they cover the canvas.
- **Transitions.** Each main clip is framed into its own canvas-size texture, and one pass blends the two with per-clip offset (slides), zoom around the center, weight, 16-tap disc blur and a wipe edge.
- **Overlays.** A quad per overlay, one pixel wider than the picture for antialiased edges. `normal` uses premultiplied blending. The other modes copy the canvas into a backdrop texture and compute `multiply`, `screen`, `overlay`, `lighten` or `darken` in the shader.
- **Decoding.** The stream pool keeps up to eight decoders for reuse and opens more only when the visible layers need them. A stream already claimed in an animation frame is never handed out again in it, so two needs of one source (a split clip with a transition, or a clip also used as an overlay) get two streams. Overlays start decoding 350 ms before they appear, like the next cut.
- **Export.** Every main clip and overlay gets a reader when it first becomes visible: a `VideoSampleSink` over its frame range, or an uploaded image. It is closed after its last frame.

## Stabilization

A stabilized clip ([ADR 11](../adr/0011-stabilization.md)) costs no extra pass or decode. `compose/stabilization.ts` loads each stabilization file once per URI when the timeline is configured, in a short-lived worker: validating a ten-minute 60 fps file (36,000 samples, 1.9 MB) takes 54–113 ms on a loaded desktop, far over a frame, while cloning the decoded file back takes about 6 ms (0.3 ms for a minute at 30 fps). Per frame it samples the file at the video frame's timestamp (one binary search into a reused correction) and writes a 2×3 affine next to the framing matrix. The framing shader and the blurred-backdrop downsample apply it to the source coordinates after the crop clamp, before rotation metadata.

Motion analysis (`analyzeMotion`, `bun run bench:motion`) runs off the main thread in the derived-job queue, one job at a time, only for clips the user stabilizes, and pauses 40 ms before each frame while the preview plays or has just seeked. On a 60 s 1280×720 H.264 clip shaken by a known crop path (up to 48 px a frame), headless Chrome 158 analyzed all 1800 frames in 12.3 s (4.9× real time) at a load average of 7, and 20–43 s at a load average of 12–23 from other jobs. Against the known path the error per frame was 0.8 px at p50, 1.1 px at p95 and 1.3 px at worst (on the 1280 px picture; 0.2–0.3 px at the 320 px analysis size), with no frame under the confidence floor and no false cut. Reading the luma plane with `VideoSample.copyTo` and box-averaging it is 1.65× faster end to end than drawing into a canvas and reading RGBA back (20.6 vs 34.2 s and 43.4 vs 72.4 s in two alternating pairs under load); rotated or odd-sized frames still take the canvas. The estimator alone takes 2.0–2.4 ms per 320×180 frame in Bun: the 6 px corner grid would cost 3.5× more if every corner were tracked, so it keeps the strongest 96, which costs the same as the old 12 px grid. A 4-level pyramid with a 7 × 7 window missed 12 of the 1799 steps on the fastest shakes; the 9 × 9 window misses none at the same speed. With the direct estimator (`web3`, [ADR 11](../adr/0011-stabilization-estimator.md)) the same clip takes 2.3–2.8 s on an idle desktop (decoding alone 1.2 s) and, against the rounded crop path FFmpeg really follows, the error is 0.03 px at p50 and 0.35 px at worst; the error figures above compared against a floored path, which cannot read under about 1 px.

## Where iOS and Android differ

| Behavior | iOS | Android | Web follows |
| --- | --- | --- | --- |
| Blend modes | Core Image blend filters | Not implemented, every overlay is `normal` | iOS formulas |
| Blending color space | Linear light (Core Image working space) | Gamma-encoded values | Android |
| `blur` transition | Gaussian, σ = 4 % of the width | 16-tap disc, radius 4 % of the width | Android |
| Background blur | Lanczos to 180 px, Gaussian σ = 1.5 + 4.5 × amount | Box to 180 px, 9-tap separable with the same spread | Android |
| Clip edges | Core Image resampling | Half-pixel coverage | Android, for overlays too |
| Covers-the-canvas test | 0.5 px slack | 1e-4 in source coordinates | Android |
| Overlay order | Array order | Lanes, same order for overlapping overlays | Array order |

## Golden frames

`bun run golden` checks 57 cases in Chromium through Playwright, built with `core` editing operations and `toEngineTimeline`, and compares each frame with a CPU reference written from the iOS formulas (affine placement, Core Image transitions and blend modes). Linear gradients as sources make bilinear sampling and blurs exact in the reference. Pixels next to an edge in the reference are skipped; elsewhere at most 0.5 % may differ by more than 10/255 and the mean difference must stay under 2/255. Colour cases check a graded clip in a dissolve and a graded translucent overlay using the screen blend mode under a timeline filter. Two cases stabilize a clip ([ADR 11](../adr/0011-stabilization.md)) under a crop and flip and over a blurred background, with a reference that applies the ADR's `source(p)` formula. Additional cases check that a video with 90° rotation metadata shows upright, and stays upright when a stabilization shifts it (the shift applies in upright picture space, not the coded frame's), that the ADR's shaky fixture (`dx` ±0.01 on alternate samples) moves a marker 3.2 px a frame unstabilized and under 0.32 px stabilized, and that playback redraws when two adjacent overlays share an image. `TRIMO_GOLDEN_SAVE=1` writes every actual and expected frame to `bench/results/golden/`.

Headless Chrome on this machine exposes the GPU through Vulkan (`--use-angle=vulkan`), which the golden suite uses. The export benchmark needs headed Chrome with ANGLE OpenGL, as in [Phase 1](web-engine-phase1.md): headless, the hardware H.264 encoder stopped producing output after six frames.

## Method and environment

Same machine and browser as [Phase 1](web-engine-phase1.md): Intel Core Ultra 7 255U (Arrow Lake-U, `xe-lpg`), Mesa 26.3.1, headed Chrome 158.0.8127.107 with ANGLE OpenGL under Playwright, a dev-server build, a 960×540 preview canvas. A composition frame counts as dropped when no frame for its index was drawn while playing from 0.5 s to 0.3 s before the end.

```sh
cd packages/web-engine
bun run bench:fixtures
TRIMO_CHROMIUM_PATH=/opt/google/chrome/chrome bun run bench --only=compose --headed --gl
TRIMO_CHROMIUM_PATH=/opt/google/chrome/chrome TRIMO_GOLDEN_HEADED=1 bun run golden
```
