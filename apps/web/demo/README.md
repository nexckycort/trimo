# Record a Trimo web demo

Run from `apps/web` after `pnpm install --frozen-lockfile` at the repository root. Use Bun, system Google Chrome, FFmpeg with X11 capture, libx264 and libass, ffprobe, xprop, curl, and the DejaVu Sans font. The GPU must be accessible to Chrome and support WebGPU in a dedicated worker. Keep the recording and encodes sequential on a machine with limited RAM.

1. Prepare the six UHD source clips and their credits.

   ```sh
   bun demo/stock.ts
   ```

   The script downloads the credited Pexels files, verifies their resolution, and stream-copies the first seven seconds of each video. The project uses silent footage, so this flow skips speech recognition.

2. Open a dedicated 1920 × 1080 X11 desktop at 60 Hz with a window manager. On KDE/Wayland, a nested compositor can provide a separate Xwayland display without using the shared desktop. For example, in a dedicated terminal:

   ```sh
   dbus-run-session -- env KWIN_RENDER_NODES=/dev/dri/renderD128 \
     kwin_wayland --virtual --xwayland --no-lockscreen --no-global-shortcuts \
     --no-kactivities --width 1920 --height 1080 --socket trimo-demo-wayland \
     --exit-with-session sh -c 'echo "Demo display: $DISPLAY"; exec sleep infinity'
   ```

   Use the printed display below. Set the render node to the local GPU when needed. Close the dedicated compositor after the take.

3. Build and record.

   ```sh
   TRIMO_DEMO_DISPLAY=:2 bun demo/record.ts --build
   ```

   Give the script an explicit display. It locates its own fullscreen Chrome X11 window and captures that window at 1080p60. It runs the Vite production build with the web e2e server and production headers. The script uses the existing e2e inspection handle for reads. All editing actions use visible controls, real file uploads, pointer gestures or keyboard shortcuts. The browser uses fresh storage, disables cache for the take and closes after capture. To reuse an already built recording bundle, omit `--build`. If needed, set `TRIMO_CHROME` to another system Chrome executable or `TRIMO_DEMO_ANGLE` to a different ANGLE backend. The WebGPU probe rejects fallback adapters. Chrome uses software 2D canvas by default for this capture setup, while WebGPU composition still uses the hardware GPU. Set `TRIMO_DEMO_ACCELERATED_2D=1` on a setup with working accelerated 2D canvas. `TRIMO_DEMO_CHROME_FEATURES` can override the comma-separated Chrome feature flags (default `Vulkan`) for a driver-specific setup. To export the UHD edit at Full HD, set `TRIMO_DEMO_EXPORT_RESOLUTION=1080p`. Set `TRIMO_DEMO_DIAGNOSTICS=1` for a preview screenshot and worker error messages during troubleshooting.

4. Render all three cuts, or pass a basename such as `trimo-vertical` to render one.

   ```sh
   bun demo/render.ts
   ```

   The cuts use cue timestamps from the recording and a short original synthesized score. The export section jumps from the live stopwatch to the actual completion, and keeps the elapsed time from the uninterrupted take. Under `~/Videos/trimo-demo/` you will find the landing, portrait, and LinkedIn MP4s, the real Trimo export, `credits.md`, and `metrics.json`. `work/` holds the raw browser capture, FFmpeg log, and edit intermediates. Set `TRIMO_DEMO_OUT` consistently on every command to use a different directory outside the checkout.

## Reading the measurements

- **CPU limitada 4×** comes from CDP's `Emulation.setCPUThrottlingRate` on the editor page. Workers, GPU and hardware codecs have their own scheduling.
- **Inicio** starts at the app navigation's performance origin and ends on the first animation frame where the visible creation button is enabled. Chrome is already open for the GPU check and capture.
- **FPS UI** counts the page's `requestAnimationFrame` callbacks. Its companion value is mean time per callback over the sample window. Neither measures the encoded clip's frame rate or preview presentation.
- **RAM pestaña** is Chrome's user-agent-specific memory estimate when available. The readout can fall back to the sole renderer's Linux PSS or to CDP's used JS heap. The label identifies which value was measured.
- **CPU Chrome** uses cumulative process CPU times from CDP, divided by elapsed time and the machine's logical CPU count. The reading covers the dedicated Chrome instance.
- **GPU render** is the busiest visible Linux DRM render client in Chrome's GPU process, using engine busy-time counters. The metric is omitted when the driver or process permissions do not expose counters.
- **Tiempo real** divides the project's duration by the wall time from pressing Export to the first frame showing completion. The export settings and output can be checked against the produced MP4.
