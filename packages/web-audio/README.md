# @trimo/web-audio

The web editor's audio engine ([ADR 7](../../docs/adr/0007-web-engine.md)). It plays the audio of a core `EngineTimeline` and is the master clock the video engine follows.

## How it works

- A decode worker (`decode.worker.ts`) decodes with WebCodecs and Mediabunny and writes PCM into `SharedArrayBuffer` ring buffers (`ring.ts`, `pcm.ts`).
- An `AudioWorklet` (`worklet.ts`) mixes the active spans (`mixer.ts`) on the audio thread, following the schedule built from the timeline (`schedule.ts`).
- Speed changes keep their pitch through Signalsmith Stretch (MIT), compiled to WebAssembly (`stretch.ts`).
- The playhead and transport state live in a shared `Int32Array` (`transport.ts`) that the page and the video worker read without messages, so the page must be cross-origin isolated.

## Entry points

- `@trimo/web-audio`: `createAudioEngine`, the real-time engine.
- `@trimo/web-audio/offline` exports `audioSchedule` to plan audio spans, `createOfflineMix` to render the mix and `meterMix` to measure it. Export and the mix check share the same metering loop.
- `@trimo/web-audio/transport`, `@trimo/web-audio/probe`: the shared transport layout and timing probes.
- `@trimo/web-audio/stretch-factory`: the Stretch wasm module, generated into `dist/` by `bun run build:stretch`.

## Commands

```sh
cd packages/web-audio
bun run build:stretch   # generate dist/stretch-factory.mjs (the web app's dev and build run it)
bun run typecheck
bun run test
bun run bench           # mixer and stretch timings in a browser; TRIMO_AUDIO_BENCH_SECONDS sets the length (1–30)
```
