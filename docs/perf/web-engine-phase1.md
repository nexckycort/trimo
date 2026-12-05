# Web engine Phase 1

`packages/web-engine` and `packages/web-audio` run as one engine behind `createEngine(canvas)`. The audio worklet's frame counter drives the video worker. In the 10-clip rerun on the Intel desktop from [Phase 0](web-engine-spike.md), both originals and proxies played through ten edits with zero audio underruns. Video stayed within 14 ms of the audible position in the browser's latency model. Deleting the clip under the playhead still requires a video seek and can miss the next-frame budget.

## Results

### 10-clip 1080p project

Ten 3 s clips, each from its own `Blob` over a 12 s 1080p30 H.264 fixture with a 48 kHz AAC tone. In the proxy run each clip passes `{ original, proxy }`: video decodes the 720p proxy and audio decodes the original.

| Measure | Originals | Proxies | Budget on the low laptop |
| --- | ---: | ---: | --- |
| `setTimeline` to first correct frame (ms) | 116.6 | 106.8 | Open a project: 500 ms |
| Play to first moving frame (ms) | 79.1 | 98.1 | Play after click: 150 ms |
| A/V offset, mean (ms) | −2.25 | +0.34 | ≤ one frame |
| A/V offset, abs p50 / p95 / max (ms) | 3.0 / 12.6 / 13.9 | 1.8 / 6.0 / 7.7 | ≤ one frame |
| Edit to correct frame, p50 / max (ms) | 17.3 / 106.1 | 19.4 / 37.8 | Next frame |
| Longest gap between frames during edits (ms) | 145.1 | 54.8 | The preview never stalls |
| Blank frames during edits | 0 | 0 | Never blank |
| Audio underruns, steady / during edits (quanta) | 0 / 0 | 0 / 0 | No underrun |
| Decoded frames held (MiB) | 94.9 | 58.0 | |
| GPU estimate: held frames + canvas (MiB) | 100.9 | 63.9 | |
| Whole-browser PSS (MiB) | 567.1 | 576.3 | Tab under 1 GB |

Each run applied the same ten edits during playback, 700 ms apart:

| Edit | Originals (ms) | Proxies (ms) |
| --- | ---: | ---: |
| Split under the playhead | 6.3, 12.8 | 17.8, 16.2 |
| Delete the next clip | 8.0, 17.3 | 19.4, 7.1 |
| Undo that delete | 23.1, 9.8 | 2.4, 23.4 |
| Delete the clip under the playhead | 106.1, 103.3 | 37.8, 22.7 |
| Undo that delete | 48.9, 35.7 | 32.3, 26.1 |

Edits that keep the current source position render on the video worker's next animation frame. Edits that put different media under the playhead hold the old picture until the seek produces a frame. In a baseline rerun on the rebased stack, switching audio lanes immediately caused 12 underruns in each case. The worklet now keeps mixing the old schedule while replacement lanes pre-roll at the current timeline position. It switches at a quantum boundary once the incoming lanes have up to 1,024 frames of PCM buffered.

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
- Playback reached the end of a timeline whose duration fell between audio samples. A subsequent seek stayed paused.
- Crashing the benchmark browser's GPU process (`chrome://gpucrash`) lost the device and the hardware decoders. The worker created a new device and decoders, and the next decoded frame arrived 2.08 s after the crash.

## Design

- **Clock.** The worklet publishes its rendered frame and the context frame each quantum. The video worker smooths the bursty counter with a first-order loop (gain 0.05, snapping its estimate on jumps over 80 ms). It subtracts `outputLatency` plus half of `baseLatency` and slews changes in that delay so the playing playhead stays monotonic. On pause and at the end it follows the buffered output to the last rendered sample. A timeline with no audio still advances because the worklet counts frames with no lanes.
- **Synced start.** `play` and `seek` raise a video hold in the transport. The worklet waits for the video worker to release the hold for that request, up to 300 ms. Video holds the start frame until the audio clock passes it.
- **Incremental audio.** Every audio lane has an id. `setTimeline` keeps a lane, with its ring and decoder, when the new span has the same source, speed and source-to-timeline offset, and either starts where it did or covers the playhead in both timelines. This keeps the playing ring through splits, trims, gain and fade changes. The decoder worker retires replaced lanes after the worklet acknowledges the switch.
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

The [production export benchmark](web-export.md) on the rebased stack rendered the 40 s project from originals to a 1,200-frame 1080p MP4 in 10.04 s. The audio-only speed test produced 2 s of decodable audio, and cancellation removed its OPFS output.
