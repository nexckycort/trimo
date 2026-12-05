# Web engine Phase 1

`packages/web-engine` and `packages/web-audio` now run as one engine behind `createEngine(canvas)`. The audio worklet's frame counter is the master clock and the video worker follows it. On the Intel desktop from [Phase 0](web-engine-spike.md), video stayed within 7.5 ms of the audible position in the browser's own latency model. Splits, deletes elsewhere on the timeline and undo showed their frame in 1–25 ms during playback without restarting a decoder. Deleting the clip under the playhead needs a seek: 29–56 ms on proxies and 103–104 ms on originals with two-second GOPs. The whole browser used 652–662 MiB with a 10-clip 1080p project loaded and playing.

## Results

### 10-clip 1080p project

Ten 3 s clips, each from its own `Blob` over a 12 s 1080p30 H.264 fixture with a 48 kHz AAC tone. In the proxy run each clip passes `{ original, proxy }`: video decodes the 720p proxy and audio decodes the original.

| Measure | Originals | Proxies | Budget on the low laptop |
| --- | ---: | ---: | --- |
| `setTimeline` to first correct frame (ms) | 111.8 | 122.3 | Open a project: 500 ms |
| Play to first moving frame (ms) | 102.2 | 90.5 | Play after click: 150 ms |
| A/V offset, mean (ms) | +0.25 | +0.03 | ≤ one frame |
| A/V offset, abs p50 / p95 / max (ms) | 3.4 / 6.0 / 6.4 | 2.6 / 6.7 / 7.5 | ≤ one frame |
| Edit to correct frame, p50 / max (ms) | 17.3 / 104.2 | 17.2 / 55.6 | Next frame |
| Longest gap between frames during edits (ms) | 140.6 | 82.0 | The preview never stalls |
| Blank frames during edits | 0 | 0 | Never blank |
| Audio underruns, steady / during edits (quanta) | 0 / 12 | 0 / 16 | No underrun |
| Decoded frames held (MiB) | 94.9 | 58.0 | |
| GPU estimate: held frames + canvas (MiB) | 100.9 | 63.9 | |
| Whole-browser PSS (MiB) | 652.4 | 661.5 | Tab under 1 GB |

Each run applied the same ten edits during playback, 700 ms apart:

| Edit | Originals (ms) | Proxies (ms) |
| --- | ---: | ---: |
| Split under the playhead | 15.1, 10.0 | 17.2, 10.2 |
| Delete the next clip | 17.3, 15.5 | 25.2, 15.8 |
| Undo that delete | 6.4, 21.4 | 2.0, 1.2 |
| Delete the clip under the playhead | 104.2, 102.8 | 55.6, 28.9 |
| Undo that delete | 33.1, 47.5 | 42.4, 39.6 |

An edit's frame lands on the video worker's next animation frame, so 1–25 ms is the 60 Hz frame boundary plus a draw. The two edits that put different media under the playhead decode new frames, so they cost a seek; the old frame stays on screen meanwhile and audio keeps playing. Those same edits leave the changed audio lane without PCM for 3–4 quanta (8–11 ms) while its decoder opens, which accounts for every underrun counted; the other lanes keep playing.

### Single clip

| Input | First frame (ms) | Random seek p50 / p95 (ms) | Scrub settle p50 / max (ms) | Play start (ms) | Render p50 / p99 (ms) | Dropped / 300 | JS memory (MiB) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1080p30 H.264 original | 115.3 | 59.7 / 93.8 | 50.3 / 67.1 | 108.6 | 0.60 / 0.99 | 0 | 30.0 |
| 720p proxy from 1080p | 86.8 | 40.7 / 57.3 | 50.4 / 50.5 | 107.3 | 0.60 / 1.25 | 0 | 26.9 |
| 4K30 H.264 original | 134.8 | 170.9 / 304.3 | 83.3 / 100.7 | 99.6 | 0.59 / 1.16 | 0 | 32.6 |
| 720p proxy from 4K | 104.0 | 41.1 / 58.8 | 50.3 / 50.6 | 105.0 | 0.58 / 1.20 | 0 | 27.3 |

Against Phase 0, random-seek p95 fell from 181 to 94 ms on the 1080p original and from 439 to 304 ms on the 4K one, because a target up to 500 ms ahead of a stream decodes forward instead of resetting it. The 4K original still misses the 100 ms scrub budget in one of five gestures, by 0.7 ms here and by 33.5 ms in a repeat run; its proxy settles in 51 ms in both. Play start now includes the 48 ms output latency, since video waits for the audio clock to reach the speaker. `createProxy` wrote both proxies in 1.7 and 2.1 s.

### Recovery

A timeline of a video clip, a clip whose `Blob` is not media, a 2400×1600 PNG and another video clip, 1 s each:

- The broken clip reported its video and audio decoder errors through `onError`, drew the background for its second, and playback reached the end.
- The PNG decoded once with `createImageBitmap`, downscaled to a 1920×1280 texture (9.4 MiB).
- `resize(640, 360)` during playback raised no error.
- Crashing the GPU process from a second tab (`chrome://gpucrash`) lost the device and the hardware decoders. The worker created a new device and decoders, and the next decoded frame arrived 2.07 s after the crash, most of it Chrome restarting the GPU process.

## Design

- **Clock.** The worklet publishes its rendered frame and the context frame each quantum. The video worker reads them from the shared transport on every animation frame and smooths the bursty counter with a first-order loop (gain 0.05, snapping on jumps over 80 ms). It subtracts `outputLatency` plus half of `baseLatency`, because the rendered counter leads the device by a whole callback right after it runs and by none just before the next. A timeline with no audio still advances, because the worklet counts frames with no lanes.
- **Synced start.** `play` and a seek during playback raise a video hold in the transport. The worklet doesn't start until the video worker has drawn the frame at the start position, or 300 ms have passed. Video holds that frame until the audio clock passes it.
- **Incremental audio.** Every audio lane has an id. `setTimeline` keeps a lane, with its ring and decoder, when the new span has the same source, speed and source-to-timeline offset, and either starts where it did or covers the playhead in both timelines. This keeps the playing ring through splits, trims, gain and fade changes. Decoders read past `outUs` so a lengthened span keeps its decoder.
- **Incremental video.** Decoders live in a pool of up to four, keyed by source. Each animation frame needs at most the cut under the playhead and the next cut within 350 ms. A need reuses a stream that already buffers its time or is less than 500 ms behind it, otherwise a stream of the same source after a seek, otherwise a new one, evicting the least recently used. An edit that leaves the frame under the playhead unchanged redraws it from the same stream.
- **Sources.** `setTimeline(timeline, sources)` maps a segment URI to a `Blob`, a URL, or `{ original, proxy }`; video plays the proxy and audio the original. URLs are read by range with Mediabunny's `UrlSource`, with no retries and an 8 MiB cache per stream.
- **Images.** An image decodes once with `createImageBitmap`, is downscaled to a 1920 px long side, and stays a texture until the timeline stops using it.
- **Recovery.** A failed decoder marks only its source: that segment shows the background and reports through `onError`, and the source is retried once the timeline stops using it or maps it to new media. A lost device is re-created up to three times along with its decoders and image textures. `dispose` never waits for WebGPU and resolves within a second.
- **Compositor.** `renderer.ts` draws a list of layers, each through the pipeline for its kind: `texture_external` for video frames and `texture_2d` for images, over shared vertex and uniform layouts. Transitions, filters, LUTs, overlays and text are further layer kinds or passes rendering into intermediate textures before the final one.

## Method and environment

The machine and browser match Phase 0: CachyOS Linux 7.3.4, Intel Core Ultra 7 255U with Arrow Lake-U graphics, Mesa 26.3.1, 30 GiB RAM, headed Chrome 158.0.8127.107 with ANGLE OpenGL under Playwright, a dev-server build and other local workload present. AudioContext reported 48 ms output and 10.67 ms base latency. These are desktop numbers; the budgets are for a low-end laptop.

- **A/V offset** compares the composition time of each frame the worker submitted, from 1 s to 6 s of playback, with the audible timeline time at that moment. The audible time comes from `AudioContext.getOutputTimestamp()` and the worklet's context-to-timeline frame offset. Display latency after submission is excluded.
- **Edit to correct frame** runs from `setTimeline` to the first submitted frame whose clip and source time match the new timeline at its composition time, within one source frame.
- **Memory**: held frames are counted at 1.5 bytes per pixel and the canvas as three swap-chain buffers. Whole-browser PSS sums `/proc/<pid>/smaps_rollup` over every Chrome process the benchmark launched, including the browser and GPU processes. Decoder-internal surfaces are not in the GPU estimate.

## Reproduce

From `packages/web-engine`, with workspace dependencies installed:

```sh
bun run bench:fixtures
TRIMO_CHROMIUM_PATH=/opt/google/chrome/chrome bun run bench --headed --gl --gpu-crash
```

`--only=clips` or `--only=project` limits the run, and `--gpu-crash` adds the GPU-process crash, which disturbs every tab in that browser. The benchmark builds web-audio's Signalsmith factory first.

## Integration

Create one engine per canvas and set the canvas's pixel size before passing it in; later sizes go through `resize(width, height)`. Call `play` from a user gesture so the `AudioContext` can resume. Pass every edit to `setTimeline`, which is cheap: it never restarts what didn't change. Use `onTime` or `readTime` for the playhead, `onError` for media and GPU errors, and await `dispose`.
