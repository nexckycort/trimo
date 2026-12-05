# Web video engine Phase 0

On the Intel desktop, a 720p short-GOP reference proxy reduced random-seek p95 from 181 to 41 ms for 1080p media and from 439 to 41 ms for 4K media. Both references settled within 43 ms after scrubbing. The run verified hardware-backed preview. Chrome's hardware H.264 encoder fails on this machine, so proxy generation falls back to the browser's own encoder and writes a valid proxy to OPFS in 1.6–6.9 s per 12 s clip.

## Results

| Input                     | First frame (ms) | Random seek p50 / p95 (ms) | Scrub settle p50 / max (ms) | Play start (ms) | Render submission p50 / p99 (ms) | Dropped / 300 | Browser memory (MiB) |
| ------------------------- | ---------------: | -------------------------: | --------------------------: | --------------: | -------------------------------: | ------------: | -------------------: |
| 1080p30 H.264 original    |            242.5 |               97.2 / 180.5 |                 50.4 / 50.8 |            41.9 |                      0.56 / 2.53 |             0 |                 21.8 |
| 720p reference from 1080p |            140.9 |                38.4 / 40.7 |                 34.0 / 41.6 |            42.1 |                      0.55 / 0.97 |             0 |                 18.6 |
| 4K30 H.264 original       |            137.6 |              221.2 / 438.8 |                50.5 / 100.5 |            47.3 |                      0.56 / 1.08 |             0 |                 24.3 |
| 720p reference from 4K    |            101.6 |                30.7 / 41.3 |                 39.6 / 42.1 |            40.6 |                      0.54 / 1.07 |             0 |                 18.7 |

The 4K original exceeded the [100 ms scrub-settle budget](../performance.md) by 0.5 ms in the slowest of five gestures. Both reference proxies met that budget. All cases met the 150 ms video-start target and submitted all 300 expected source frames over ten seconds. Audio and timeline drag were outside the benchmark. The browser memory measurements cover a single clip and exclude GPU residency, so they cannot establish the ten-clip 400 MB budget.

## Method and environment

CachyOS Linux 7.3.4 on an Intel Core Ultra 7 255U, Intel Arrow Lake-U graphics, Mesa 26.3.1 and 30 GiB RAM. Playwright drove headed Chrome 158.0.8127.107 with ANGLE OpenGL for media acceleration and a non-fallback Intel Xe-LPG WebGPU adapter. This was a desktop dev-server run with other local workload present. Both originals are 12 s at 30 fps with a two-second GOP and B-frames. The offline reference proxies have a 1280 px long side, 360 frames and eight-frame GOPs with ordered presentation timestamps.

First frame and seeks run from the main-thread API call to worker GPU submission. The harness checks the decoded presentation timestamp for all 50 seeded seeks per input and for the last seek of each of five scrub gestures. Play start is the first new frame after play from zero. Render times measure CPU submission, and dropped frames count missing source timestamps. GPU execution time and physical presentation are outside these measurements. Memory comes from `performance.measureUserAgentSpecificMemory()` after playback.

Playwright Chromium 141.0.7390.37 acquired the Intel WebGPU adapter headless with ANGLE Vulkan but rejected H.264 decoding. Chrome 158 acquired the adapter with the minimal Vulkan flags but advertised the tested H.264 configuration only without the hardware preference. Headed Chrome with ANGLE OpenGL played both originals. Its hardware encoder returned `Encoding error` on both proxy attempts. A standalone WebCodecs probe reproduced the failure and Chrome logged that it could not allocate a mappable NV12 shared image. The table's reference proxies were generated with FFmpeg solely for the benchmark. [Playwright codec support](https://playwright.dev/docs/browsers) · [Chromium VA-API documentation](https://chromium.googlesource.com/chromium/src/+/refs/heads/main/docs/gpu/vaapi.md)

## Proxy generation

`createProxy` asks for the hardware encoder first. When `VideoEncoder.isConfigSupported` rejects it, or encoding fails, it retries the job with `hardwareAcceleration: 'no-preference'`, which is still Chrome's platform encoder. On this machine the hardware attempt fails with `OperationError: Encoding error` within 67–82 ms, and the retry succeeds.

| Input               |  Transcode, four runs (s) | Proxy                                                  |
| ------------------- | ------------------------: | ------------------------------------------------------ |
| 1080p30 H.264, 12 s | 1.64 / 1.99 / 3.75 / 6.88 | `avc1.42c01f`, 1280 px, 360 frames, GOP 8, no B-frames |
| 4K30 H.264, 12 s    | 2.11 / 3.52 / 3.54 / 5.60 | `avc1.42c01f`, 1280 px, 360 frames, GOP 8, no B-frames |

Each run read the proxy back from `proxies/<assetId>.mp4` in OPFS and played it through the engine. In the last run, made on the final code while an Android emulator used four cores, the 1080p proxy had random-seek p50 / p95 of 39.0 / 57.3 ms, scrub settle p50 / max of 39.2 / 98.4 ms and play start of 49.3 ms. The 4K proxy had 39.9 / 41.6 ms, 24.6 / 40.5 ms and 39.9 ms. That load also dropped 1–3 of 300 proxy frames, so the dropped-frame and render numbers above come from the quieter reference run. A failed job removes the empty file it created, so a missing proxy never looks like a finished one.

## Reproduce

From `packages/web-engine` after installing workspace dependencies:

```sh
pnpm exec playwright install chromium
bun run bench:fixtures
bun run bench
bun run bench:dev
```

For a Linux Chrome build with working H.264 hardware decode, set `TRIMO_CHROMIUM_PATH` to its executable and use `bun run bench --headed --gl`. To measure the FFmpeg references instead of generated proxies, run `bun run bench:fixtures --reference-proxies` and append `--reference-proxies` to the benchmark command. Without FFmpeg, the page attempts to make original test fixtures with WebCodecs.

## Preview integration

[Phase 1](web-engine-phase1.md#integration) added audio, proxies through `{ original, proxy }` sources and incremental timeline updates to this API.

Call `createEngine(canvas)` once per canvas and set its pixel dimensions before transfer. Use a COOP/COEP-isolated page. Pass the schema-v4 timeline to `setTimeline`. Its optional source record maps segment URIs to imported `Blob` or `File` objects, or replacement URLs. With no mapping for a segment the worker fetches its URI. `createProxy(assetId, file)` queues a single background job and returns the resulting `File` from `proxies/<assetId>.mp4`. Supply it through the same source record once generation succeeds. Use `onTime` or `readTime` for the playhead, and `onError` for media or GPU errors. Call `dispose` to release the worker and canvas resources.

Phase 0 renders main-track video cuts using the project aspect ratio and solid background color. The worker warms a second decoder ahead of a cut. Each new decoded frame requires a fresh WebGPU external texture and bind group. The renderer reuses its pipeline, sampler, uniforms and descriptor objects. Next, measure hardware proxy encoding on a machine where it works, compositor presentation and memory on a multi-clip project.
