# Web text rendering

The web engine draws texts the way the native engines do (`TextRendering.kt`, `TextRenderer.swift`): each text is laid out and rasterized once into a bitmap at the project frame's resolution, and the bitmap is placed, scaled, rotated and faded per frame. The code is in `packages/web-engine/src/text/`.

## How it works

- **Raster**: `layout.ts` is the pure layout (font fit to the widest word, greedy wrapping at 90 % of the frame width, alignment, padding and stroke or shadow bleed, per-word span styles, the typewriter reveal map). `raster.ts` paints it on a CPU-backed `OffscreenCanvas` 2D (`willReadFrequently`) in the render worker, and `pass.ts` uploads it to a WebGPU texture.
- **Cache**: a texture is keyed by everything that changes its pixels (text, largest size, colors, font, alignment, stroke, shadow, spans, frame size). Moving, trimming, keyframing or animating a text reuses its texture. A texture no text in the timeline uses any more (after an edit or a preview resize) is freed right away; textures that leave the screen stay until the cache passes 64 MiB, then the least recently used go first.
- **Per frame**: `placement.ts` evaluates keyframes and the in and out animations without allocating, and the quad's position, scale, rotation, opacity and typewriter reveal go to the GPU as uniforms (one `writeBuffer` per frame, a dynamic offset per text). The typewriter reveal is a clip in the fragment shader, so it never re-rasterizes. A static text costs one textured quad.
- **Lookahead**: the next text starting within 1.5 s is rasterized one per frame before it shows, so captions appear without a raster spike. A seek rasterizes the texts it lands on synchronously.
- **Redraws**: the worker redraws when a text appears, disappears or moves (keyframes, animation windows), and once more when its animation ends so the last state is shown, even if the video frame is unchanged.
- **Composition**: the shared compositor (`compose/compositor.ts`) owns the text cache and draws the quads last, in the pass that writes the output after the main clips, transitions, overlays and the timeline filter lane, so texts sit above every overlay and are never graded, as in `TimelineScene.swift` and Android's composition effects. Keyframed placement comes from `writeTextPlacementAt` in `core`, the same span and easing maths as `writeTransformAt`. A lost GPU device disposes the compositor and its text textures with the other GPU caches, and the next device rasterizes them again.

## Fonts

The worker loads the fonts mobile bundles (`apps/mobile/modules/trimo-engine/fonts`, OFL and Apache 2.0) with `FontFace` when it starts. The preview doesn't wait for them: it draws without texts until they load, then redraws; an export waits for them before its first frame. Vite emits them as same-origin assets, so COEP allows them. A missing or failed font falls back to the system font and the engine reports it once through `onMissingFonts`. If the system font itself fails, it falls back to `sans-serif`.

## Platform differences

The web follows Android where the two native engines differ:

| | Android | iOS | Web |
| --- | --- | --- | --- |
| `system` font | Roboto Bold (`Typeface.DEFAULT_BOLD`) | SF Bold | Roboto Bold (`@fontsource/roboto` 5.3.0, OFL, Latin and Latin Extended) |
| Missing font | `DEFAULT_BOLD` | System font | System font, reported |
| Line height | Font ascent + descent, no extra padding | CoreText line height + 1 px | Font ascent + descent (`fontBoundingBox`) |
| Box alpha | 140/255 | 0.55 | 0.55 |
| Shadow blur | Skia radius 0.08 × font size | CoreGraphics blur of the same radius | Skia's radius-to-sigma (0.57735 r + 0.5) |
| Static text origin | Sub-pixel | Rounded to whole pixels | Sub-pixel |

Curved text is not in the project model or the native engines yet; it needs an `ENGINE_SCHEMA_VERSION` bump on every platform. The highlight of the spoken word is split into one text per word before it reaches the engines ([ADR 22](../adr/0022-spoken-word-captions.md)).

## Goldens

`bun run golden:text` renders eight frames in Chromium through Playwright (templates, wrapping and alignment, stroke, shadow, box and rotation, per-word spans, an animation frame, the font fallback, a letterboxed project, and texts over a multiply overlay in the middle of a dissolve with a warm filter lane) and compares them with `golden/snapshots/` (a pixel differs when a channel is more than 32 off; at most 0.2 % may differ). It needs a GPU: Chromium's SwiftShader WebGPU adapter loses the device on the renderer's first frame. `UPDATE_GOLDENS=1` rewrites the snapshots, and a failing frame is written to `golden/output/`.

## Benchmark

`bun run bench --only=texts` plays 10 s of the 1080p fixture in a 960 × 540 preview, first alone and then with 20 texts (all 12 templates, fade-outs, keyframed texts that move every frame) and 16 single-line captions (32 texts in all).

| Run | Display | Frames submitted | Render p50 / p95 / p99 / max | Longest gap | Text textures |
| --- | --- | --- | --- | --- | --- |
| Video only | 63.7 Hz | 29.8 Hz (video rate) | 0.67 / 3.48 / 10.07 / 26.21 ms | 64.7 ms | 0 |
| 20 texts + captions | 63.9 Hz | 63.3 Hz | 0.57 / 3.04 / 9.28 / 16.13 ms | 41.4 ms | 1.1 MiB |
| Video only, unified compositor | 62.5 Hz | 29.9 Hz (video rate) | 0.64 / 0.95 / 1.27 / 2.04 ms | 46.4 ms | 0 |
| 20 texts + captions, unified compositor | 74.2 Hz | 73.8 Hz | 0.37 / 0.80 / 1.03 / 1.83 ms | 27.6 ms | 1.1 MiB |
| 20 texts + captions, earlier run | 69.8 Hz | 69.3 Hz | 0.44 / 1.98 / 4.88 / 8.23 ms | 28.3 ms | 1.1 MiB |

With texts that move, the preview redraws at display rate. Render time is the worker's per-frame time, including the text update. Before switching the raster canvas to the CPU, the upload from a GPU-backed 2D canvas to WebGPU took 4–43 ms per text (it stalls on a cross-context sync) and the same project dropped to 55 Hz with 124 ms gaps; on the CPU canvas a text rasterizes and uploads in about 1–3 ms.

The machine is the [Phase 1](web-engine-phase1.md) desktop (Intel Core Ultra 7 255U, headed Chrome 158.0.8127.107, ANGLE OpenGL, dev server) with other local workloads running; the budgets are for a low-end laptop and still need measuring there.

```sh
bun run bench:fixtures
TRIMO_CHROMIUM_PATH=/opt/google/chrome/chrome bun run bench --headed --gl --only=texts
TRIMO_CHROMIUM_PATH=/opt/google/chrome/chrome TRIMO_GOLDEN_HEADED=1 bun run golden:text
```
