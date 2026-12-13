# Trimo Motion / FFrames integration

This first implementation deliberately uses the existing timeline and compositors. It adds no project-file or engine-schema changes, no frame transfers over JS, and no native runtime dependencies. The scene builder is pure TypeScript so it can be used by both editor apps and the MCP host. It evaluates overlay transforms independently of playback history. The editor stores the compiled ordinary layers, not executable code.

## Use in the editor

Open a project containing a video or image clip. In the Text menu select Animated titles, Lower third, Credits or Telemetry. The preset inserts editable title and subtitle layers as a single edit. Select a layer to customize text, color, placement, duration, animation or delete it. The presets are available in Spanish and English. Telemetry uses editable placeholder text; it does not read sensors. Credits is a two-line card, not a rolling credits sequence.

## Use from a coding agent

Install the repository's normal dependencies and build the local MCP server:

```sh
pnpm install
pnpm --filter trimo-mcp run build
node apps/mcp/dist/cli.js --editor-url http://localhost:5173
```

Use the normal web development command in `apps/web/package.json`. Configure the MCP client with that executable/arguments; see `apps/mcp/README.md` for pairing. Call `connect` and `get_state` first. Use a project that already has a main-track clip. The new tools are available in the rebuilt local MCP; they are not in the previously published npm release.

Example `add_motion_graphic` arguments (title):

```json
{"preset":"lowerThird","title":"Nestor Cortina","subtitle":"Colombia en moto","startUs":0,"durationUs":3000000,"accent":"#ffb454"}
```

Example normalized route (a schematic, not a geospatial basemap):

```json
{"preset":"route","title":"Ruta de montaña","subtitle":"Viaje en moto","startUs":0,"durationUs":5000000,"points":[{"x":0.1,"y":0.8},{"x":0.3,"y":0.5},{"x":0.6,"y":0.6},{"x":0.9,"y":0.2}]}
```

Example waveform (supply normalized amplitude samples yourself; it fades in, not a live FFT visualizer):

```json
{"preset":"waveform","title":"Soundtrack","startUs":0,"durationUs":3000000,"samples":[0.1,0.4,0.7,1,0.6,0.3,0.8,0.4]}
```

Route points are normalized x/y with origin at top left. The marker traverses equally spaced-in-time waypoints; route geometry is baked to an image, not editable point by point. The route and waveform are drawn by a Rust rasterizer compiled to WebAssembly that ships inside `trimo-mcp`, so nothing needs to be installed. The scene compiler produces a list of validated shapes (numeric geometry and hex colors, never SVG text); they are rasterized to a transparent 512×512 PNG and streamed through the existing upload bridge. Only overlay positions/transforms and text are editable after import. No arbitrary SVG, markup or native code is executed by MCP. Temporary files are removed after the bridge request settles.

Input bounds: 0.5–60 seconds, 2–40 route points spaced at least 51 ms apart, 2–64 waveform amplitudes, and no motion scene beyond the current timeline duration. Pass `ifRevision` when available. Internally, even if the caller omits it, the revision read before rendering is used when applying edits. Preview and export use the same existing layers.

## FFrames pipeline for complex graphics

See upstream https://fframes.studio/ and https://github.com/dmtrKovalenko/fframes. Install the upstream agent skill and create a trusted project on your development machine:

```sh
npx skills add https://fframes.studio
cargo install --locked cargo-fframes
cargo fframes new my-video
cd my-video
cargo run --release -- preview
cargo run --release -- render --help
cargo run --release -- render
```

Choose the supported output options for your installed version. For visual QA use `frame`, `strip`, `inspect` and `preview` when available in your selected backend. For 3D, Lottie and shader scenes, implement them in that separate Rust project; they do not become editable native vector layers in Trimo. Inspect and approve any generated code before running Cargo, which can execute build scripts. The MCP server intentionally does not offer an arbitrary shell or Rust execution tool.

Import the output using `import_fframes_render`:

```json
{"path":"/absolute/path/to/out.mp4","placement":"timeline","atUs":0}
```

For a green-screen composition (render with a matching solid background):

```json
{"path":"/absolute/path/to/overlay.mp4","placement":"overlay","atUs":1000000,"chroma":"#00ff00"}
```

The renderer's file must be accessible from the MCP process. MP4 H.264/AAC is the preferred cross-platform interchange; WebM and other files are only supported when the actual editor decoder accepts the codec. Chroma key is optional and approximate; alpha-video compatibility is not guaranteed. PNG overlays preserve transparency. FFrames animations are imported as media, with trim, transform and effects available through the normal editor.

## Verification and limits

Executed in the implementation environment:

```sh
bun scripts/motion-smoke.mjs --raster
tsc --noEmit --strict --noUncheckedIndexedAccess --exactOptionalPropertyTypes --target es2022 --module nodenext packages/core/src/motion-scenes.ts
```

Both passed: six scene presets, invalid inputs, deterministic route evaluation, and three actual PNG renders with transparent backgrounds and opaque foregrounds. The strict check covered the pure scene module only. Bun tests cover model insertion (`motion-scenes.test.ts`, `vector-scenes.test.ts`) and MCP wire schemas (`motion-tools.test.ts`, `audio-visualizer.test.ts`, `rasterize.test.ts`). No device build, full MCP session, actual FFrames render, export benchmark or GPU profiling was run. The tool registry UI was reviewed against the repository's React composition and React Native guidance: module-level definitions, existing tool controls, localized labels, no new component state, no frame-loop work; visual/device review remains outstanding.

The following advanced update addresses parts of the original future-work list. No claim of performance improvement over the existing compositor is made.

## Advanced motion update

This update adds two MCP tools (55 total), a Rust graphics crate (compiled to WebAssembly) and a bounded WebGPU preview raster cache. It retains the project file and engine wire schema: the generated primitives become ordinary transparent image overlays with keyframes, avoiding migration and preserving compatibility. It does not turn the editor into a full vector path editor or replace the existing compositors.

### Vector scenes

Call `add_vector_scene` after connecting. Each layer is a rectangle, ellipse, triangle, ring or star, with a hex color and one or more transform keyframes. Positions are normalized to the canvas, scale is relative to canvas width, rotation is in degrees, and opacity is 0–1. The first offset must be zero, subsequent offsets must be at least 51 ms apart, and the last offset must be less than duration. Up to 16 layers, 40 frames per layer and 200 total edit operations are accepted. Layers are independently selectable/editable in the timeline, but their path and fill color are baked into the PNG; regenerate or replace media to change them.

```json
{"startUs":0,"durationUs":3000000,"layers":[{"shape":"ring","color":"#ffb454","frames":[{"offsetUs":0,"x":0.3,"y":0.5,"scale":0.3,"rotation":0,"opacity":0},{"offsetUs":1000000,"x":0.5,"y":0.5,"scale":0.5,"rotation":45,"opacity":1}]}]}
```

Each primitive is a short list of validated shapes that the bundled WebAssembly rasterizer (`packages/graphics-rs`) turns into a transparent PNG, with antialiased edges and straight alpha. Identical shape/color combinations are rasterized and uploaded once per call. The crate is not embedded in the Android, iOS or web playback engines; the editor animates the PNGs with its existing compositors. It is built and tested with `cargo test`, its checked-in build is compared in CI by the `graphics-rs` job of `.github/workflows/quality.yml`, and `bun packages/graphics-rs/build.ts` rebuilds it.

### Audio

The web transport bar shows a live spectrum of the actual mixed playback audio (before the preview mute switch). It uses a lazily connected Web Audio `AnalyserNode`, a reused 128-bin array and a 15 Hz canvas update, not React state per frame. It stops polling when paused and is hidden on narrow screens. This monitor is editor-only, not a timeline layer or a mobile feature.

Use `add_audio_visualizer` to create an exportable synchronized overlay from a local audio or video file:

```json
{"path":"/absolute/path/to/music.wav","startUs":1000000,"durationUs":3000000,"sourceStartUs":0,"mode":"spectrum","color":"#ffb454","fps":30,"x":0.5,"y":0.78,"scale":0.8}
```

The alternative mode is `waveform`. The MCP uploads the audio or video file to the open editor, which decodes its audio, reads the requested window with a 2048-point FFT (spectrum: 48 log-spaced bars from 40 Hz to 16 kHz on a dB scale with a short release; waveform: 96 peak columns over about 85 ms) and draws each frame to a canvas. The frames go through the platform's H.264 encoder (hardware when available) into a silent 640×360 MP4 in OPFS, with a solid green or magenta key chosen from the foreground color, and the editor adds it as a chroma-key overlay in the same edit. Bars sit on even pixel boundaries, so 4:2:0 chroma subsampling leaves the key and the foreground pure. A short input is padded with silence. The clip duration is rounded upward to a complete output frame and then trimmed to the requested duration in the project. The source must be a file on the MCP machine; this command does not add the source audio to the project. Align its source offset with the actual audio clip. The overlay reacts to the source file's audio, not later timeline effects, speed changes or the full project mix; regenerate it after changing those. It needs the web editor to be connected and runs in the same derived-job queue as reverse and cutouts, one job at a time. The source's whole file is uploaded to the editor, which removes it when the job ends.

### WebGPU image raster cache

The preview image cache now has a separate 64 MiB soft budget, weighted LRU eviction and frame-local pinning. Static image/graphic textures are reused across transform keyframes, removed assets and GPU device loss release resources, and pending loads are cancelled on source removal. Active/nearby textures are protected even if they temporarily exceed the budget. This is a preview cache, not a new native Skia cache; the preexisting text cache and export readers are unchanged. No claim of a measured device/GPU speedup is made.

### Validation in this delivery

- Ran `bun scripts/motion-advanced-smoke.mjs --raster`: five primitive types, interpolation and validation, LRU pinning/disposal and five actual transparent PNGs from the bundled wasm rasterizer.
- Ran `bun scripts/motion-smoke.mjs --raster`: original six presets and actual transparent PNGs still work.
- Ran strict TypeScript for the pure scene and cache modules, plus Bun tests for wire ops, schema registry, cache, vector scenes, the wasm rasterizer, the visualizer's FFT and bar geometry, and `cargo test` for `packages/graphics-rs`.
- The web e2e flow `agent adds a route graphic, a vector scene and audio visualizers with no ffmpeg available` (`apps/web/e2e/agent-motion.e2e.ts`) drives a real MCP server against the editor with `ffmpeg` and `ffprobe` replaced by stubs that record any call: it adds a route, a vector scene and two visualizers, decodes the visualizer MP4 and checks its bars and key color, and asserts the stubs were never run. `.github/workflows/graphics.yml` runs both smoke scripts. GPU execution, the audio monitor in a browser and native device playback/export remain unverified here; the visualizer has not been run on Android or iOS, which don't use this tool. GPX import, editable 3D/Lottie UI and a true native vector-layer editor remain future work.
