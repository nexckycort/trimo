# Web import

Importing 4K clips starts three kinds of background work at once: the copy to OPFS, timeline thumbnails and waveforms in the media worker, and one proxy at a time in its own worker ([ADR 3](../adr/0003-proxy-media.md)). `bun run bench:import --headed` imports six 8 s 3840×2160 30 fps H.264 clips with AAC into a new project, then measures until every proxy is written:

- **Main thread**: every `requestAnimationFrame` interval, and long tasks.
- **Preview**: the interval between frames the engine submits, when the editor plays from the moment the clips land on the timeline.
- `--idle` imports without playing. `--trace` writes a Chrome trace to `node_modules/.import-bench/import-trace.json`.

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
- With proxies and thumbnails turned off, playing the six 4K originals alone gave the same p95 interval (about 23 ms). That jitter belongs to the preview decoding 4K originals in software until their proxies exist, not to the background work.

## Design

- **Pipelined proxy frames.** `proxySurface` serializes submissions but no longer waits for a frame's readback before taking the next one, and `proxy.worker.ts` keeps up to three frames in flight (one per readback buffer), handing them to the encoder in order.
- **Playback first.** `createEngine` registers its transport and a shared last-seek time with `watchPreview`. The proxy worker reads both from shared memory before each frame and keeps one frame in flight while the preview plays or for 500 ms after a seek, which is the old pace: proxies still progress during playback, but never compete harder than before.
