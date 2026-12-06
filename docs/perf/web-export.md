# Web export Phase 1

The benchmark exports the same `Bench simple` project as mobile's `t12_export`. It uses ten four-second 1920 × 1080 H.264 originals with AAC tones and the core defaults of H.264 at 30 fps and 10 Mbps, with 128 kbps stereo audio. FFmpeg is used to generate the fixture media.

## Results

| Metric | First run | Repeat |
| --- | --- | --- |
| Export wall time | 32.77 s | 15.12 s |
| Media duration ÷ wall time | 1.22× realtime | 2.65× realtime |
| Chrome PSS, idle → sampled peak | 368 → 787 MiB (+420 MiB) | 352 → 808 MiB (+456 MiB) |
| Output | 50,073,380 bytes | 50,073,327 bytes |
| Video | 1920 × 1080, 1,200 frames, `avc1.640c28` | 1920 × 1080, 1,200 frames, `avc1.640c28` |
| Audio | Opus at 48 kHz, stereo | Opus at 48 kHz, stereo |
| Video / audio duration | 40.000 / 40.000 s | 40.000 / 40.000 s |

Both runs used Chrome 158.0.8127.107 with the same export worker and fixtures. Other local workloads were active and their load varied between runs.

Mediabunny counted the packets and decoded a composited frame and a non-silent audio sample. Chrome selected the `no-preference` video encoder configuration and reported AAC encoding unavailable. The audio-only check exported a four-second Blob original at 2× speed and read back two seconds of decodable Opus. Canceling an in-progress export removed its OPFS entry.

## Method

The runner builds the benchmark with Vite and drives a headed Chrome session on CachyOS Linux with an Intel Core Ultra 7 255U and integrated Intel graphics. Wall time runs from the call to `exportVideo` until the OPFS `File` is returned. Media inspection happens after the timed interval. The runner samples combined Chrome process PSS every 500 ms via CDP and Linux `smaps_rollup`. This includes the browser and GPU process CPU-side memory and excludes GPU residency. The [web editing memory budget](../performance.md) measures the tab while editing. The export figures describe a different workload.

The [mobile baseline](2026-12-05-baseline.md) reports 17 s (2.3× realtime) on the Galaxy A06, 34 s (1.2×) on the realme C53 and 11 s (3.6×) on the Galaxy A35. The mobile benchmark times the native UI export trace. The web run uses the same workload and measures the browser API through OPFS persistence. The desktop and phones use different codec stacks and hardware. The export scenario is a throughput baseline.

## API

Call `exportVideo(timeline, sources, options, { onProgress, onFormat, signal })` with the timeline from `toExportRequest` and original files or source URLs keyed by timeline URI. The dedicated worker shares the WebGPU main-track compositor and processes audio in blocks through the playback scheduler, mixer and Signalsmith stretch. The compositor covers main-track cuts, still frames, project aspect ratio and solid backgrounds.

Progress is the fraction of composition time submitted, with completion reported after the MP4 is finalized. `onFormat` reports the actual audio codec and the video encoder preference. AAC produces a `.m4a` file for audio-only jobs. When AAC is unavailable, the ISO BMFF container can carry Opus and the result uses the `.mp4` extension for both video and audio-only. H.264 and HEVC use the requested codec and prefer the hardware encoder where available.

The compositor draws into a texture that the GPU converts to I420 and reads back without blocking, so the encoder receives CPU frames and Chrome never copies the canvas back synchronously ([4K notes](web-4k.md)). The output uses MP4 Fast Start with space reserved for the index. The worker writes packet data to OPFS with encoder and muxer backpressure. An aborted job rejects with the supplied abort reason and removes its partial file. After consuming a successful file, call `releaseExport(file)` to remove it from OPFS.

## Reproduce

Install workspace dependencies. Build the Signalsmith factory before bundling the export worker, and use ES module output for Vite workers to load the factory on demand.

```sh
bun scripts/bench/make-project.ts
(cd packages/web-audio && bun run build:stretch)
cd packages/web-engine
mkdir -p "$HOME/.cache/t3-export-bench"
TMPDIR="$HOME/.cache/t3-export-bench" TRIMO_CHROMIUM_PATH=/usr/bin/google-chrome-stable \
  bun run bench --export --headed --gl
```
