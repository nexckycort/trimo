# Web import

Importing 4K clips starts three kinds of background work at once: the copy to OPFS, timeline thumbnails and waveforms in the media worker, and one proxy at a time in its own worker ([ADR 3](../adr/0003-proxy-media.md)). `bun run bench:import --headed` imports six 8 s 3840×2160 30 fps H.264 clips with AAC into a new project, then measures until every proxy is written:

- **Main thread**: every `requestAnimationFrame` interval, and long tasks.
- **Preview**: the interval between frames the engine submits, when the editor plays from the moment the clips land on the timeline.
- `preview.duringPlayback` measures from Play to the earlier of playback ending or all proxies finishing. It includes the gaps at both ends of that window. `preview.untilProxied` also counts redraws when a proxy arrives after playback has ended.
- `--trimmed` starts each clip at 700 ms and checks the source timestamps submitted during playback. `--sustained` plays five consecutive copies of the same six clips and checks that at least one proxy finishes while the transport is still playing. The bench reports how many proxies finish during playback and when the first one finishes.
- `--idle` imports without playing. `--trace` writes a Chrome trace to `node_modules/.import-bench/import-trace.json`.
- `--playback` then rewinds and plays the finished proxies for 10 s and reports the main thread, the preview and any preview stall over 100 ms in that window. With `--trace`, the trace covers only that window (`playback-trace.json`).

## Results

Intel Core Ultra 7 255U (integrated Intel Xe graphics), Chrome 158 on Linux with Vulkan, quiet machine. This Chrome decodes H.264 in software and encodes in hardware.

| Import of six 4K clips | Before | After |
| --- | ---: | ---: |
| Proxies, idle editor (s) | 41.9 | 30.8 |
| Main thread, idle: intervals over 20 ms | 13 | 13 |
| Proxies, playing the whole time (s), two runs | 63.0 / 62.3 | 57.8 / 57.7 |
| Main thread while playing: intervals over 33 ms | 11 / 10 | 6 / 5 |
| Main thread while playing: longest interval (ms) | 68 / 69 | 54 / 52 |
| Main thread while playing: p95 interval (ms) | 23.1 / 23.0 | 23.1 / 23.0 |
| Long tasks on the main thread | 0 | 0 |
| Preview while playing: frames per second | 22.9 / 23.4 | 23.4 / 24.8 |

These runs closed each decoded source frame after its readback. The final code closes it as soon as it's submitted to the GPU, so a hardware decoder never waits on three held 4K frames. With other jobs loading the machine (load average 3–11), interleaved runs of the playback case still ranked the same:

| Import while playing, machine under load | `main` | Close after readback | Close on submit |
| --- | ---: | ---: | ---: |
| Proxies (s), two rounds | 82.1 / 75.9 | 69.0 / 71.7 | 60.5 / 69.1 |
| Main thread: intervals over 33 ms | 38 / 26 | 23 / 25 | 14 / 16 |

`bun run bench --only=clips` in `packages/web-engine` (one 12 s clip, headless) went from 5.0 s to 1.6–2.0 s for a 1080p proxy and from 8.9 s to 4.7–6.6 s for a 4K proxy across runs of both variants, with the same 360 frames, GOP of 8 and timestamps in order.

## What the trace showed

- No JavaScript blocks the main thread: there are no long tasks before or after. The dropped frames come from the GPU process, whose main thread was busy about 70 % of the import with WebGPU flushes and queue submits from workers, so the compositor started frames late.
- The proxy worker spent 27 ms of every frame in the GPU scale step and under 1 ms waiting for the decoder or the encoder. It waited for each frame's YUV readback (`mapAsync`) before submitting the next, although the readback already had three buffers.
- With proxies and thumbnails turned off, playing the six 4K originals alone gave the same p95 interval (about 23 ms). [Preview before proxies](#preview-before-proxies) shows that playing the finished proxies gives it too, so it doesn't come from the 4K originals.

## Design

- **Pipelined proxy frames.** `proxySurface` serializes submissions but no longer waits for a frame's readback before taking the next one, and `proxy.worker.ts` keeps up to three frames in flight (one per readback buffer), handing them to the encoder in order.
- **Playback first.** The proxy worker keeps one frame in flight while the preview plays or for 500 ms after a seek. When the visible preview needs the decoder, the proxy worker spaces its decode requests by at least 125 ms. The next request becomes eligible at that deadline, so sustained playback leaves time for proxies to finish.

## Preview before proxies

Every software H.264 decode in the page, whether for the preview, a proxy or a thumbnail, runs on the renderer's single `Media` thread. During the import it was 71 % busy, with 49 s of 73 s in `VideoDecoderBroker::Decode` at about 19 ms per 4K frame. Mediabunny's `VideoSampleSink`, which the proxy worker read frames from, keeps up to 40 packets queued in its decoder, so every preview decode waited behind that backlog. The preview fell behind and played a few frames a second.

The proxy worker now drives its own `VideoDecoder` from an `EncodedPacketSink`. While the preview plays, or within 500 ms of a seek, it keeps one decode request queued; otherwise it keeps eight. A preview decode then waits behind at most one proxy frame.

Interleaved A/B runs against `main` (`f0f4d32`), importing while playing. The first table pins the whole bench, Chrome included, to four CPUs with `taskset -c 0-3`, to stand in for the 4-core laptop in [`docs/performance.md`](../performance.md). It ran headed on the 60 Hz desktop at a load average of 1–6.

| Pinned to 4 CPUs, three runs each | `main` | Bounded decode queue |
| --- | ---: | ---: |
| Preview frames before all proxies | 1083 / 810 / 671 | 1189 / 1071 / 1076 |
| Preview interval p95 (ms) | 56 / 77 / 76 | 59 / 55 / 64 |
| Preview fps in the first 5 s | 29.7 / 26.2 / 27.3 | 28.4 / 29.0 / 28.9 |
| Main thread: intervals over 33 ms | 4 / 3 / 7 | 7 / 4 / 8 |
| Main thread: p95 interval (ms) | 23.3 / 23.1 / 23.3 | 23.0 / 23.0 / 23.2 |
| Proxies (s) | 50.3 / 55.9 / 55.0 | 58.0 / 56.8 / 57.5 |
| Proxies with the editor idle (s) | 31.5 | 30.6 |

Unpinned, on a nested KWin display, with other agents' emulators and tests loading the machine:

| Unpinned, nested display | `main` | Bounded decode queue |
| --- | ---: | ---: |
| Load average 12–13: preview frames before all proxies | 74 | 931 |
| Load average 12–13: main thread intervals over 33 ms / longest (ms) | 44 / 167 | 3 / 50 |
| Load average 12–13: proxies (s) | 73.3 | 62.6 |
| Load average 4–8, two runs: preview frames | 944 / 1263 | 1049 / 1387 |
| Load average 4–8, two runs: main thread intervals over 33 ms | 5 / 1 | 3 / 1 |
| Load average 4–8, two runs: proxies (s) | 59.2 / 58.5 | 59.7 / 57.9 |
| Idle editor, two runs: proxies (s) | 30.8 / 31.1 | 29.9 / 28.1 |

The more contended the CPU, the more the preview gains. On a quiet machine with 14 threads, the two are within run-to-run noise. Proxies take about the same time.

### The 23 ms p95 on the main thread

On the 60 Hz desktop, playback keeps about a quarter of the page's frame intervals between 20 and 25 ms, with almost none over 33 ms, so the page still renders about 59 fps. The cause is not the originals:

| Playing, headed, quiet machine (`main`) | p95 (ms) | Over 20 ms | Over 33 ms |
| --- | ---: | ---: | ---: |
| 4K originals, proxies off | 22.8 | 545 of 2379 | 1 |
| 4K originals, proxies off, engine draws skipped | 22.0 | 627 of 2196 | 0 |
| Finished proxies | 22.9 | 354 of 1112 | 0 |
| Idle | 16.7 | 0 | 0 |

In a trace of the proxy case, the GPU process main thread was 40 % busy. Most of that came from two workers with their own 60 Hz animation loops: the engine's WebGPU submits plus the YUV upload of each software-decoded frame, and the timeline worker's GPU-rasterized 2D canvas at about 49 rasters a second. Those tasks take 2–6 ms each and push the page's compositor frames back by a few milliseconds. [Steady playback](#steady-playback) follows up on it.

### Not taken

- **`prefer-hardware` for originals.** The preview already asks for it. This Chrome has no hardware H.264 decoder with ANGLE Vulkan, so it falls back to software.
- **A lower preview frame rate for clips without a proxy.** P-frames still have to be decoded, so drawing fewer frames doesn't relieve the `Media` thread. Skipping drawing altogether didn't change the main thread (table above).
- **Proxy for the clip under the playhead first.** The queue already follows import order, which is the playback order in this bench, so it can't show a gain here. It still matters after a seek to a later clip. Proxy files are written through `createWritable`, which only becomes readable on close, so a partial proxy would need chunked files.

## Playback under a two-core CPU quota

```sh
cd apps/web
TRIMO_CHROMIUM_PATH=/opt/google/chrome/chrome systemd-run --user --scope -q -p AllowedCPUs=4-7 -p CPUQuota=200% bun bench/import.ts --headed
```

The scope confines Chrome and the bench to four efficiency cores and two cores' worth of CPU time. It leaves the GPU unrestricted. Chrome 159 on this Linux machine decoded H.264 in software. In the baseline trace, its hardware encode attempt also fell back to OpenH264.

In the baseline trace, video decode jobs occupied 66 s of the 81 s import on the renderer's Media thread. The second proxy's decoder request queue never exceeded one, so the existing playback throttle was active. Across the run, bin and timeline thumbnails requested 36 video decodes against roughly 1,500 proxy requests. As the preview fell behind, its decoder reset 89 times, often seeking back to the same keyframe. The main thread still averaged 60.3 fps.

Proxy decoding uses the 125 ms pacing interval while the visible preview plays or scrubs video above 1080p, or needs a missing or late frame from a smaller video or video matte. The preview signals lateness once the playhead is more than 50 ms or one frame duration past the decoded frame, whichever is larger. A hidden tab releases decoder priority and keeps the usual playback throttle. Idle proxies keep the existing queue and pipeline.

During continuous playback, the preview holds its current picture until a frame at or after the next clip's in-point is available. A stream running behind keeps decoding until a later keyframe can advance the submitted source timestamp by at least 250 ms. Explicit seeks and playback startup still wait for the requested frame.

The before runs use `49310058` with the same playback instrumentation. The initial after runs use the decoder priority behavior in `967683c2`. The shared host was also running an emulator. The numbers cover active playback, including the gaps at the start and end.

| Run | Preview fps | p95 interval (ms) | Longest interval (ms) | Proxies ready (s) |
| --- | ---: | ---: | ---: | ---: |
| CPU quota, before | 1.6 | 545.5 | 29,328.4 | 83.3 |
| CPU quota, after | 14.6 | 164.2 | 469.6 | 103.6 |
| CPU quota, after | 29.9 | 48.4 | 105.0 | 78.3 |
| CPU quota, after | 28.8 | 54.8 | 282.6 | 79.6 |
| Uncapped, before | 1.2 | 466.5 | 40,072.5 | 83.7 |
| Uncapped, after | 20.1 | 97.8 | 396.8 | 85.1 |
| Uncapped, after | 28.7 | 51.7 | 354.2 | 81.3 |
| Uncapped, after | 29.5 | 50.3 | 124.7 | 81.2 |

The longest active-playback gap stayed below 500 ms in all six after runs. Two of the three CPU-quota runs delivered at least 28.8 fps from the 30 fps sources. Proxy completion ranged from 78.3 to 103.6 s under the quota.

With the same CPU quota, `bun run bench:editor --headed` opened the project in 141 ms, started playback in 128 ms and settled its slowest scrub in 56 ms. The budgets are 500, 150 and 100 ms, respectively.

### Trim boundaries and proxy progress

The review of `967683c2` reproduced 29.2 fps, a 218 ms longest gap and all proxies ready in 82 s under the quota. With a 700 ms in-point and a one-second GOP, it found 64 frames submitted before the in-point across five cuts. It also found zero proxies after 193 s of replaying the untrimmed timeline.

The bench's `--trimmed --sustained` run uses 30 clips that reference the same six media files. It measures completed proxies during one continuous play, including the first proxy's completion time.

| CPU-quota run | Preview fps | p95 interval | Longest interval | Proxies ready | Proxies during Play |
| --- | ---: | ---: | ---: | ---: | ---: |
| Standard import, paced decode | 29.7 | 48.8 ms | 108.5 ms | 70.2 s | 1 of 6, first at 31.2 s |
| Trimmed sustained import, paced decode | 29.5 | 46.8 ms | 1,279.4 ms | 80.3 s | 6 of 6, first at 31.2 s |

The trimmed run submitted 2,338 frames across all six source clips and zero frames before 700 ms. Its longest gap between submitted frames was 537 ms. The longer value in the table includes the initial wait for a trimmed frame after Play.

The editor benchmark with paced decoding measured 134 ms to open, 136 ms to play after a click and 58 ms for its slowest scrub under the same quota.

## Steady playback

`bun run bench:import --headed --playback --trace`, interleaved against `main` (`6e548e2`) on the 60 Hz laptop panel, with other agents loading the machine. GPU process busy is the share of the 10 s window in which its main thread (`CrGpuMain`) ran tasks.

### What the GPU process did

On `main`, `CrGpuMain` was 39–41 % busy while playing the proxies:

- **Timeline raster, 1.3 s per 10 s.** The timeline worker redrew its whole canvas about 49 times a second because the playhead moved, and every redraw was a raster flush of 2–3 ms in the GPU process.
- **Frame uploads, 1.0–1.2 s per 10 s.** Each software-decoded 720p proxy frame is copied into a GPU image (`WritePixelsYUV`, about 4 ms) when the engine imports it, 29 times a second. Without a hardware decoder that copy can't be avoided; the WebGPU passes themselves took 0.2–0.4 s.

The engine already did the rest of what a lean preview needs: it draws only when the frame, time-dependent layers or filters change, so a 30 fps clip presents 30 times a second; the canvas matches its device-pixel size; it's configured `opaque`; video goes through `importExternalTexture`, and nothing is read back on the preview path.

### Design

- **The playhead is a DOM element.** The timeline worker posts the playhead's x only when its rounded position changes, and the main thread moves an element with `transform`, which the compositor applies without raster. The canvas no longer redraws for the playhead, during playback or scrubbing.
- **Hover and snap guide on a second canvas.** The worker draws them on a transparent canvas above the clips, clearing only the columns it drew before, so moving the pointer doesn't redraw the clips either.
- **The clip canvas redraws only when it changes**: the project, selection, view, a gesture, media arriving, or the playhead lighting or unlighting a keyframe diamond.
- **Proxies keep their last frames.** The proxy worker's decode loop stopped once the last packet was sent and no frame was waiting, without flushing the decoder, so the frames still inside it were dropped. Proxies built while the preview played (one decode in flight) lost about their last 0.5 s, and the preview froze for that long before every cut.

### Results

| Playing finished proxies, 10 s | `main` | This change |
| --- | ---: | ---: |
| GPU process busy | 39.3 / 40.0 / 40.9 / 40.1 % | 30.6 / 29.2 / 29.2 / 28.9 / 28.9 % |
| Timeline raster in the GPU process | 1.27–1.36 s, 49 a second | 0 |
| Preview fps | 28.6 | 30.1 |
| Longest preview gap | 520–544 ms, at the cut at 8 s | 52 ms |

The main thread showed two modes that followed the state of the display, not the code:

| Main thread, 10 s | Load average | Frames | p95 (ms) | Longest (ms) | Over 33 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| `main`, display awake | 4.8–6.1 | 600 | 16.7 | 17.3 | 0 |
| This change, display awake | 1.8–4.8 | 600 | 16.7 | 17.5 | 0 |
| This change, display awake | 6.0–9.8 | 593 | 16.7 | 33.3 | 0 |
| `main`, screen locked, three runs | 3.8–9.8 | 598–614 | 23.5 / 23.5 / 23.7 | 25 | 0 |
| This change, screen locked, three runs | 0.5–5.4 | 621–628 | 23.1 / 22.9 / 22.9 | 25 | 0 |

While the panel was awake, both held a locked 60 fps. Once the session's screen locker was active, every run, either branch, rendered 60–63 frames a second with a quarter of the intervals between 20 and 25 ms: the frames weren't late, they were no longer paced by the panel's vsync. The 23 ms p95 above and in [the previous section](#the-23-ms-p95-on-the-main-thread) is likely this effect, so measure with the display awake and check that a run renders 60.0–60.2 fps.

Scrubbing, dragging, zooming and scrolling in `bun run bench:timeline` still drop no frames, and a 10 s scrub now redraws the clip canvas once instead of 600 times ([web timeline](web-timeline.md#results)).

