# Web audio spike

## Playback design

`@trimo/web-audio` exposes an asynchronous `createAudioEngine()` with `setTimeline(timeline)`, `play(atUs?)`, `pause()`, `seek(us)`, `currentTimeUs`, and `dispose()`. The factory uses the TypeScript mixer by default and accepts a compiled `mixerWasm` module for the Rust variant. Call `play` from a user gesture to resume the browser audio context. Preview URIs come from core's `toEngineTimeline(project, previewUris)`; relative URIs resolve against the page.

Mediabunny demuxes in a dedicated worker and uses WebCodecs for encoded audio. The worker duplicates mono, takes the first two channels of multichannel media, and linearly resamples float PCM to the context rate, interpolating across decoded packet boundaries. It uses the MIT-licensed Signalsmith Stretch 1.3.2 WASM factory for clips with a speed change. It opens sources within one second of the playhead, sets up one 256 KiB planar ring per active or upcoming span, and releases the rings as spans end. A seek starts a new buffer generation and playback waits for up to 1,024 frames per source before output resumes.

The worklet applies clip gain, fades, the ADR 5 linear transition crossfade, and a soft knee above 0.8. Core encodes main-track mute as zero segment gain. A 3 ms edge ramp smooths hard edits and playback restarts. The worklet's shared frame counter supplies `currentTimeUs` in composition time, including silent gaps. On starvation the worklet fills missing samples with silence and advances the clock.

## Reproduce

The package targets cross-origin-isolated Chromium with 128-frame quanta. The Vite build uses ES module workers and serves the page with COOP `same-origin` and COEP `require-corp`.

```sh
pnpm install --frozen-lockfile --filter @trimo/web-audio...
mise install rust@1.92.0
cd packages/web-audio
pnpm exec playwright install chromium --only-shell
bun run bench
bun run test
```

`bun run build:stretch` extracts the worker-callable factory from the pinned official npm build. Run it before bundling a consuming app. `bun run build:mixer` adds the `wasm32-unknown-unknown` target and produces the optional SIMD module under `dist/rust`; nothing else needs Rust, and the Rust mixer tests skip without it. Unit tests also exercise those two artifacts when built.

## Method

One production Vite build ran on a ThinkPad T14 with an Intel Core Ultra 7 255U and 30 GiB RAM, Linux x86-64, and Playwright Chromium 159.0.8154.6 headless. Each mixer rendered 30 seconds at 48 kHz for each source count, across 11,250 quanta per case. Each source decoded a local stereo Opus file through its own lane. Opus always decodes at 48 kHz, so the run doesn't exercise resampling; `src/pcm.test.ts` covers it. The main thread ran a 50 ms busy loop every 200 ms, including during startup and the seek. The latency measurements start immediately before `play()` and `seek()` and end on the first non-silent worklet output quantum. Startup includes initial decode and excludes engine creation. The benchmark performs a cold refill at 45% of the clip length after the playback run.

A dedicated timer worker published Chromium's high-resolution clock over shared memory. The worklet recorded elapsed time for active-lane selection, ring reads, ramps, mixing, and limiting. The clock updates in approximately 5 µs steps. Both variants compute the same gain curve in TypeScript. The Rust path copies each ring slice and its gains into preallocated WASM memory before accumulating with SIMD. Scheduler delays can skew individual timings, particularly the maximum. The underrun count records quanta with missing PCM. Headless playback measures worklet output and excludes speaker latency and hardware audio glitches.

## Results

| Sources | Mixer | Quantum p50 (µs) | p99 (µs) | Max (µs) | Underruns | Play (ms) | Seek (ms) |
| ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 2 | TypeScript | 10 | 25 | 545 | 0 | 26.05 | 15.16 |
| 2 | Rust/WASM SIMD | 5 | 30 | 1645 | 0 | 43.07 | 11.34 |
| 8 | TypeScript | 15 | 45 | 1550 | 0 | 58.40 | 51.98 |
| 8 | Rust/WASM SIMD | 20 | 60 | 1670 | 0 | 51.94 | 41.55 |
| 16 | TypeScript | 40 | 85 | 1845 | 0 | 101.64 | 81.78 |
| 16 | Rust/WASM SIMD | 45 | 75 | 1015 | 0 | 53.99 | 38.23 |

Use TypeScript for Phase 0. At 16 sources its 85 µs p99 consumed 3.2% of the 2.67 ms quantum and all 11,250 quanta had PCM available. Rust's 75 µs p99 at 16 sources saved 10 µs and its median was 5 µs higher. Retain the SIMD implementation for repeatable comparisons as the mixer grows. Both mixers stayed within the quantum budget on this desktop run. Play and refill timings include decode, so their variation across cases measures the full path.

### Pitch-preserving stretch

The worker benchmark times Signalsmith's seek and process calls on synthetic stereo input. It reports processing time per second of output at 48 kHz and excludes source reading and resampling.

| Speed | Stretch kernel (ms per output second) |
| ---: | ---: |
| 0.25× | 17.08 |
| 0.5× | 15.35 |
| 2× | 14.52 |
| 4× | 15.91 |

The 2× playback smoke run decoded one Opus source and passed it through Signalsmith. It rendered 750 quanta with zero underruns, started in 88.89 ms and refilled after a seek in 24.47 ms. The synthetic Bun tests verified that a 440 Hz tone stayed within 12 Hz at each speed and that the output reached zero at both segment edges with the adjacent samples below 0.01 in magnitude. The measurements cover a single stretched source and unity-speed mixes. Concurrent stretching and lower-end desktop hardware remain unmeasured.
