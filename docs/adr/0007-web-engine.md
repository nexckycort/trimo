# 7. The web engine

## Decision

The web editor has its own engine, `packages/web-engine` (video) and `packages/web-audio` (audio), behind the same boundary as the native one ([ADR 2](0002-engine-boundary.md)): it receives `toEngineTimeline` (same `ENGINE_SCHEMA_VERSION`) plus `play`, `pause` and `seek`, and owns decoding, composition, rendering, proxies, thumbnails and export.

- **Codecs**: WebCodecs (`VideoDecoder`, `VideoEncoder`, `AudioDecoder`, `AudioEncoder`), which use the platform's hardware codecs. This is [ADR 1](0001-platform-codecs.md) on the web: no ffmpeg.wasm and no bundled software codec.
- **Containers**: Mediabunny (MPL-2.0) demuxes and muxes MP4, MOV and WebM, reading `File` and OPFS handles by range.
- **Video**: decoding and composition run in a dedicated worker. Each `VideoFrame` goes into WebGPU with `importExternalTexture` and is composited by WGSL shaders on an `OffscreenCanvas` transferred from the page. Frames never reach the main thread or wasm memory.
- **Audio**: a decode worker writes PCM into `SharedArrayBuffer` ring buffers, and an `AudioWorklet` mixes them. Speed changes keep their pitch through Signalsmith Stretch (MIT) compiled to wasm, like AVFoundation and Media3 do natively. The audio clock is the master clock; the video worker follows it.
- **Shared state**: the page is cross-origin isolated (COOP/COEP), so the playhead and transport state are `SharedArrayBuffer`s that the UI reads without messages.
- **Proxies**: [ADR 3](0003-proxy-media.md) applies unchanged. Proxies are written to OPFS with the platform encoder.
- **Export** runs in the browser with the same engine, reading the originals.

## Why

- Hardware codecs and the GPU are where video speed comes from. WebCodecs and WebGPU are JavaScript APIs, so the fastest path keeps frames as GPU objects passed from one to the other; copying them into wasm memory would add a CPU copy per frame.
- Wasm pays off where the garbage collector or the lack of a native API hurts: real-time audio and time-stretching. Anything else moves to wasm only when a profile shows it. Motion analysis for stabilization did: in Rust with SIMD128 its per-frame estimator went from 7.6 to 1.6 ms and a 60 s 720p analysis from 18.3 to 4.4 s ([ADR 11](0011-stabilization-engines.md#how-the-engines-render-it)). Hand-written wasm modules are Rust with a plain C ABI, built by a pinned toolchain and checked in, with CI rebuilding them to compare; the same crate (`packages/motion-rs`) runs on Android through JNI.
- Rendering on the main thread and scheduling `AudioBufferSourceNode`s from it made other web editors stutter while the user interacted. Workers and a worklet keep playback independent of React.

## Consequences

- Changing the engine timeline shape updates `core`, Swift, Kotlin and the web engine in the same PR.
- Only browsers with WebCodecs, WebGPU and cross-origin isolation are supported: Chromium desktop first. Firefox and Safari come later, behind a WebGL2 fallback if needed.
- Cross-origin isolation means every third-party resource the editor loads (fonts, LUTs, stickers) must be same-origin or served with CORP/CORS headers.
