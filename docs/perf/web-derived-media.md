# Web derived media

`createReversedMedia` and `createCutoutMatte` run in their own workers, one job at a time, and write to OPFS. The benchmark times both on a short check clip and on a 10 s full-size clip, then decodes every output back.

## Results

These measurements used the original 10 s landscape fixture.

| Job | Source | Output | Run 1 | Run 2 |
| --- | --- | --- | --- | --- |
| Reverse, 10 s | 1920 × 1280, 30 fps, 2 s GOP with B-frames, stereo AAC | 1920 × 1280 H.264, 300 frames, Opus | 13.35 s (0.75× realtime) | 13.66 s (0.73×) |
| Cutout matte, 10 s | Same original, no proxy | 360 × 240 H.264, 300 frames | 13.28 s (0.75×) | 10.98 s (0.91×) |
| Reverse, 1.3 s | 480 × 320, variable frame rate, mono AAC | 480 × 320, 32 frames, Opus | 0.37 s | 0.30 s |
| Cutout matte, 1.3 s | Same | 360 × 240, 32 frames | 2.04 s | 1.65 s |
| Photo matte | 5472 × 3648 JPEG | 720 × 480 grayscale PNG | 0.85 s | 1.00 s |

Each run starts from a fresh browser profile, so the first matte includes downloading the 244 KiB model and compiling the 10.6 MiB WebAssembly runtime. The short matte is mostly that start-up. The load average was 15 to 17 from other jobs on the machine during both runs.

A matte reads the proxy when there is one. These matte figures decode the 1920 px original instead, which is the slowest case.

A version that held frames as CPU `ImageData` in a 64 MB window took 126 s for the same 10 s clip. At this size the window held 6 frames, so each 60-frame GOP was decoded about ten times, and every decoded frame was read back even when it was then dropped. The job now reads the GOP's packet timestamps first, keeps only the frames it will write, and holds up to 128 MB of frames, about the 0.5 s chunk the iOS reverse job holds at 1080p. Held frames stay on the GPU as `ImageBitmap`s: copying hardware-decoded frames to CPU memory with `VideoFrame.copyTo` took 43 ms per frame.

## Checks

For both outputs the benchmark compares the frame count with the source frames in the range, expects a key frame every 8 frames, and expects decode order to equal presentation order (no B-frames). It also checks the matte timestamps against the source timing and the reverse timestamps against the mirrored source timing, both within 9 µs. Each reversed frame must match the source frame in reverse order, with a mean difference under 7 levels. The reversed audio must be silent where the source was silent and loud where it was loud. The matte must be 360 px on its long side, silent, and span dark to light. The photo matte must be a single-channel PNG. A cancelled reverse job must leave no file in OPFS, and a repeated request must reuse the completed file. A WebGPU pass then samples both mattes through `cutoutWgsl` and must give zero coverage outside the person and full overlay alpha inside.

Chrome reported no AAC encoder, so the reversed audio is Opus in MP4, the same rule as export.

The current benchmark takes its full-size range from the end of a 10-minute clip with portrait rotation metadata. It expects 300 upright output frames from each job, checks the matte at the trim start, and checks the two reversed audio channels on both sides of their one-second window boundaries. It also checks that cancelling a running matte job leaves no partial file and preserves the abort reason.

## Method

CachyOS Linux 7.3.4, Intel Core Ultra 7 255U with integrated Arrow Lake-U graphics, 30 GiB RAM. Playwright drove headed Chrome 158.0.8127.107 with ANGLE OpenGL on a production Vite build served with COOP/COEP. Times run from the API call until the asset is returned, after the file is moved into place in OPFS.

The fixtures animate [a CC0 portrait by Wendelin Jacober](https://commons.wikimedia.org/wiki/File:Women_Portrait_Creative_Commons.jpg) with FFmpeg zooms and add generated tones. They are written to the gitignored `scripts/bench/fixtures/derived/`.

Headless Chrome with ANGLE Vulkan here has no WebGPU adapter and can't create the GPU `ImageBitmap`s the reverse job holds, and headless ANGLE OpenGL loses the WebGPU device during the effect check. Run the benchmark headed.

## Reproduce

```sh
cd packages/web-engine
mkdir -p "$HOME/.cache/t3-derived-bench"
TMPDIR="$HOME/.cache/t3-derived-bench" TRIMO_CHROMIUM_PATH=/usr/bin/google-chrome-stable \
  bun run bench:derived --headed --gl
```

The first run downloads the portrait and needs FFmpeg.
