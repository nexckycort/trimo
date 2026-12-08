# @trimo/web-engine

The web editor's video engine ([ADR 7](../../docs/adr/0007-web-engine.md)). Like the native engines, it receives the core `EngineTimeline` plus `play`, `pause` and `seek`, and owns decoding, composition, rendering, proxies, thumbnails and export ([ADR 2](../../docs/adr/0002-engine-boundary.md)). Audio is [`@trimo/web-audio`](../web-audio/README.md), whose clock this engine follows.

## How it works

- **Codecs:** WebCodecs decodes and encodes with the platform's hardware codecs; Mediabunny demuxes and muxes MP4, MOV and WebM. No ffmpeg.wasm or bundled software codec ([ADR 1](../../docs/adr/0001-platform-codecs.md)).
- **Composition:** decoding and composition run in a dedicated worker (`engine.worker.ts`). Each `VideoFrame` is imported into WebGPU as an external texture and composited by WGSL shaders (`compose/`, `look/`, `text/`) on an `OffscreenCanvas` transferred from the page. Frames never reach the main thread.
- **Proxies:** preview and scrubbing play proxies written to OPFS with the platform encoder (`proxy.ts`, [ADR 3](../../docs/adr/0003-proxy-media.md)).
- **Export:** runs in the browser with the same compositor, reading the originals (`export/`).
- **Media jobs:** thumbnails and waveforms (`media/`), reversed clips (`reverse/`), cutout mattes from MediaPipe (`cutout/`, [ADR 4](../../docs/adr/0004-cutout-mattes.md)) and motion tracks for stabilization (`motion/`, [ADR 11](../../docs/adr/0011-stabilization.md)).

## Entry points

`src/index.ts` exports `createEngine` (preview playback), `exportVideo`, `createProxy`, `createMediaWorker`, `createReversedMedia`, `createCutoutMatte` and `analyzeMotion`.

## Commands

```sh
cd packages/web-engine
bun run typecheck
bun run test          # pure logic; golden frames are skipped
bun run golden        # compositor golden frames in Chromium (needs a GPU)
bun run golden:text   # text rendering golden frames
bun run bench         # preview and export benchmarks in a browser (--export for export only)
bun run bench:dev     # the benchmark page on a Vite dev server
bun run bench:fixtures   # generate H.264 fixtures with FFmpeg, if installed
bun run bench:derived    # reverse and cutout job benchmarks
bun run bench:motion     # motion analysis of a 60 s shaky 720p clip
```

Changing the engine timeline shape means bumping `ENGINE_SCHEMA_VERSION` in `core` and updating Swift, Kotlin and this engine in the same PR.

## Derived media

Call `createReversedMedia({ assetId, source, inUs, outUs, signal, onProgress })`
with the original video as a `Blob` and the source trim range in integer
microseconds, up to 30 seconds. The promise returns the derived core `Asset`, ready to pass to
`reverseClip` with the same trim range. It is stored in OPFS at
`media/<assetId>-<inUs>-<outUs>.mp4`. The output contains upright H.264 video
and reversed audio when the source has an audio track. The engine uses AAC
where the browser can encode it and Opus otherwise.

Both `signal` and `onProgress` are optional. Progress goes from 0 to 1 after
the output is committed to OPFS. Aborting rejects the job with the signal's
reason. Queued requests and active workers can both be cancelled. A completed
file with the same source ID and range is reused.

Call
`createCutoutMatte({ assetId, source, kind, inUs, outUs, proxy, signal, onProgress })`
with a video or image `Blob`. Pass `kind: 'image'` with `inUs: 0` and
`outUs: 0` for a photo. For a video the engine checks the optional
`proxy` and then OPFS's `proxies/<assetId>.mp4` before using the original.
Pass the returned asset and the original range to `applyCutout`. The matte
is stored at `media/matte-<assetId>-<inUs>-<outUs>.mp4` or
`media/matte-<assetId>-0-0.png`.

## Compositor integration

Resolve `EngineCutout.uri` alongside the overlay media and pass it to
`openCutoutSource` from `src/cutout/effect.ts`. Give each active matte its
own source. Map composition time through `matteTimeUs` and seek the matte
when seeking the overlay. The source owns its frames. Use the frame from
`frameAt` to import a WebGPU external texture for the current draw, and
call `close` when retiring the source. If an active matte frame is pending,
wait for its wake callback before drawing that overlay. Apply
`cutoutAlpha` from `cutoutWgsl` to the overlay's straight alpha using source
UV coordinates and the feather setting from `EngineCutout`.
