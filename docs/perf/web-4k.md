# Web editor with 4K media

A demo take that imported six 4K clips showed grey thumbnails for five of them, a 4K export at 0.15× realtime with the UI at about 10 FPS, and GPU process crashes with some Chrome flags. This page records the causes, the fixes and the numbers before (main at `1bad498`) and after.

## Results

Two harnesses, both on a production build in headed Chrome with the editor page throttled to 4× CPU. They import the same six 3840 × 2160 H.264 clips (7 s each, 42 s on the timeline) and export at 30 fps.

- **Probe** imports the clips, waits for thumbnails and proxies, plays for 3 s, scrubs, then exports at 4K and 1080p. It counts `requestAnimationFrame` callbacks and does nothing else on the page.
- **Demo take** is the recording script: it captures the window with FFmpeg, draws a HUD on every frame and polls CDP metrics every second. It also adds a split, a transition, a filter and an animated text before the 4K export.

An Android emulator from another session used about four cores during every run (load average 10–20), so repeated runs vary by about 15 %. The ranges cover every run.

| Probe | Before | After |
| --- | ---: | ---: |
| Thumbnails: all six clips filled after import | 21.9–39.2 s | 3.1–6.9 s |
| Proxies: all six written | 188–201 s | 62–85 s |
| 4K export | 131 s (0.32×) | 95–117 s (0.36–0.45×) |
| 1080p export | 54–68 s (0.63–0.79×) | 38–47 s (0.90–1.12×) |
| UI during the 4K export | 57.5 FPS | 58.4–59.3 FPS |
| UI during 3 s of playback | 51.6–52.3 FPS | 59.0–59.7 FPS |
| UI while scrubbing | 48.9–60.0 FPS | 59.1–60.0 FPS |

| Demo take | Before | After (two takes) |
| --- | ---: | ---: |
| 4K export | 274 s (0.15×) | 187 s, 190 s (0.22×) |
| UI during the export, median of 1 s samples | 10.3 FPS | 26.5, 26.4 FPS |
| UI while editing, median of 1 s samples | 50.0 FPS | 46.8, 47.1 FPS |
| GPU process crashes | 0 | 0 |

In the take, most of the main thread's time during the export goes to the harness: its HUD callback (2.5 s of 15 s traced), CDP messages (1.8 s) and the layout and paint of the stopwatch it rewrites every frame. The app's own JavaScript took under 0.5 s.

## Causes and fixes

- **Thumbnails.** The media worker decoded thumbnails asset by asset in one long queue, so later clips waited for every tile of the earlier ones. It now gives each visible asset its first tile before the rest, decodes into a CPU-backed canvas, and retries assets whose file arrived after the request. 4K streams count as four of the eight decoders the engine keeps open, so a 4K timeline doesn't hold eight UHD decoders.
- **Export readback.** Chrome copied every composited canvas frame back from the GPU for the software encoder (`OnCopyToGpuMemoryBuffer`), synchronously on the GPU process main thread. That thread also composites the page, so the UI stalled while exporting. The compositor now draws into a texture, and two render passes convert it to I420 (BT.709, limited range) on the GPU. The three planes are copied into one of three mapped buffers, so the next frame renders while the previous one is read back, and the encoder receives CPU `VideoFrame`s.
- **Export queue.** The worker drained the muxer after every frame. It now waits only when four packets are queued, for audio and video alike.
- **GPU crashes.** With `--enable-features=AcceleratedVideoEncoder`, Chrome on Linux under X11 hands VA-API encoders canvas frames through a GBM NV12 buffer it cannot allocate (`Can't create buffer -- unsupported config: usage=GPU_READ, format=(Y_UV, 420, …)`), and the GPU process exits with code 133. Proxy generation hit it in every import run, and a hardware export hit it once per export. Both now feed the encoder CPU I420 frames: proxies scale and convert with WebGPU, and exports use the readback above. With these flags, main crashed twice during each import; the new build didn't crash during imports or hardware exports.
- **Proxies.** The proxy worker scaled 4K frames on a software 2D canvas. It now scales and converts them on the GPU, and falls back to the 2D canvas without WebGPU.
- **Edit hot path.** The transform box ran a `requestAnimationFrame` loop for as long as the editor was open, and it was the busiest function on the main thread while editing. It now redraws only when the project, the selection, the panel size or the playhead moves an animated item.

## Export throughput

In a trace of the 4K export, OpenH264 kept its thread busy for 8.8 of 13.5 s. Chrome's software H.264 encoder uses one thread per encoder, so it sets the limit. The GPU process main thread was busy 40 % of the time. Its largest costs were WebGPU submissions and the upload of software-decoded 4K frames.

Two encoders working on separate 4-second chunks ran slower than one in back-to-back runs: 109 s against 100 s at 4K and 54 s against 47 s at 1080p, with the UI at 56–57 FPS against 58–59 FPS. Decoding and uploading 4K frames on the shared GPU process thread limited them, so the export keeps a single encoder.

## Hardware encode on this machine

Chrome 158 reports `video_encode: disabled_software` with the default flags, so exports use OpenH264.

| Chrome features | H.264 1080p | H.264 4K | HEVC 4K | 4K decode |
| --- | --- | --- | --- | --- |
| `Vulkan` (default for the takes) | no | no | no | no |
| `Vulkan,AcceleratedVideoEncoder` | yes | yes | no | no |
| `AcceleratedVideoEncoder,AcceleratedVideoDecodeLinuxGL` with ANGLE OpenGL | yes | yes | no | yes |

With `Vulkan,AcceleratedVideoEncoder` the probe exported 4K in 86 s (0.49×) and 1080p in 51 s (0.83×), with 4K decoding still in software, and no GPU crash. Proxies took 93 s for all six, against 62–85 s with the software encoder.

## Method

Chrome 158.0.8127.107 headed under Playwright on a nested KWin Xwayland display at 1920 × 1080, with ANGLE Vulkan, the `Vulkan` feature and software 2D canvas. The machine is the Intel Core Ultra 7 255U from [Phase 1](web-engine-phase1.md#method-and-environment). Traces use CDP tracing with the `devtools.timeline`, `gpu`, `media` and V8 sampling categories. The crash repro used accelerated 2D canvas with `AcceleratedVideoEncoder` and `AcceleratedVideoDecodeLinuxGL`, and counted `GPU process exited` lines in Chrome's log.

## What's left

- In the demo take, the first 5 s after import ran at 24–27 FPS instead of 45: thumbnails and proxies now do in those seconds what used to take minutes. Pace proxy generation so it yields to playback and editing.
- Hardware decoding needs `AcceleratedVideoDecodeLinuxGL` and ANGLE OpenGL on this machine; with them, 4K exports would no longer be bound by software decoding.
- Measure on the low-end laptop from [`docs/performance.md`](../performance.md).
