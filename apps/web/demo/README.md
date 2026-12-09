# Record a Trimo web demo

Run from `apps/web` after `pnpm install --frozen-lockfile` at the repository root. Use Bun, system Google Chrome, FFmpeg with X11 capture, libx264 and libass, ffprobe, xprop, curl, and the DejaVu Sans and Fira Sans Condensed fonts. The GPU must be accessible to Chrome and support WebGPU in a dedicated worker. Keep the recording and encodes sequential on a machine with limited RAM.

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
     --exit-with-session ./hold.sh
   ```

   `--exit-with-session` takes a single executable, so `hold.sh` is a two-line script that runs `echo "Demo display: $DISPLAY"` and then `exec sleep infinity`. Use the printed display below. Set the render node to the local GPU when needed. Close the dedicated compositor after the take.

3. Build and record.

   ```sh
   TRIMO_DEMO_DISPLAY=:2 bun demo/record.ts --build
   ```

   Give the script an explicit display. It locates its own fullscreen Chrome X11 window, imports the six clips and waits for every proxy before it starts capturing, so the take opens on a ready project. It then captures the window at 1080p60 while `edit.ts` runs a fast scripted edit at real speed: filter cycling while playing, scrubbing, three splits, a delete, a trim, a reorder, a transition, a 2× speed change, a keyframed zoom, a title, a scrub sweep, a final playback and an export. Clicks go through visible controls with a drawn cursor and click ripple, shortcuts go through the keyboard, and each step leaves a cue in `metrics.json`. It runs the Vite production build with the web e2e server and production headers, without CPU throttling. The browser uses fresh storage, disables cache for the take and closes after capture. To reuse an already built recording bundle, omit `--build`. If needed, set `TRIMO_CHROME` to another system Chrome executable or `TRIMO_DEMO_ANGLE` to a different ANGLE backend. The WebGPU probe rejects fallback adapters. Chrome uses software 2D canvas by default for this capture setup, while WebGPU composition still uses the hardware GPU. Set `TRIMO_DEMO_ACCELERATED_2D=1` on a setup with working accelerated 2D canvas. `TRIMO_DEMO_CHROME_FEATURES` can override the comma-separated Chrome feature flags (default `Vulkan`) for a driver-specific setup. The UHD edit exports at 1080p; set `TRIMO_DEMO_EXPORT_RESOLUTION=4K` to export at UHD. Set `TRIMO_DEMO_DIAGNOSTICS=1` for a preview screenshot and worker error messages during troubleshooting.

4. Render all three cuts, or pass a basename such as `trimo-vertical` to render one. Add `--plan` to print each shot's source window without encoding.

   ```sh
   bun demo/render.ts
   ```

   The cuts run on a 120 BPM grid, so every shot is a whole number of beats (30 frames) and every cut lands on a kick. `score.ts` synthesizes the original track from the shots' sections: drops with kick, clap, hats, sidechained bass and chords, a snare roll and riser into the second drop, and an impact with a decaying chord on the end card. Each shot frames the part of the UI where the action happens: single 16:9 punch-ins for the landing cut, and the preview stacked over a zoomed timeline, tool panel or inspector for the portrait and LinkedIn cuts. Kinetic titles use Fira Sans Condensed Heavy; shortcut chips come from the take's key cues. The export appears for two seconds, sped up with the factor on screen, and the end card plays over the real export. Under `~/Videos/trimo-demo/` you will find the landing, portrait and LinkedIn MP4s, the real Trimo export, `credits.md` and `metrics.json`. `work/` holds the raw browser capture, FFmpeg log and edit intermediates. Set `TRIMO_DEMO_OUT` consistently on every command to use a different directory outside the checkout.

5. For a promo that pairs the web editor with another source, export the take's web clips and synthesize the score from an outside compositor's plan.

   ```sh
   bun demo/duo.ts clips
   bun demo/duo.ts score plan.json score.wav
   ```

   `clips` writes 60 fps JPEG frames of each edit from the take, with their key chips, into `work/duo/web/`, and lists them in `clips.json`. The export clip is sped up to two seconds, and its `speed` says by how much, so the compositor can label it. `score` reads `{ sections, accents }`, where sections use the same kinds as the cuts and accents are cut times in seconds, and writes the punchier variant of the score: a driven bass, off-beat chord stabs and a hit on every cut.

6. To assemble a finished cut inside the editor itself, write a plan and let the script edit it through the UI.

   ```sh
   TRIMO_DEMO_DISPLAY=:2 bun demo/assemble.ts --build plan.json
   ```

   The plan (`assemble-plan.ts`) lists the clips in order with how many seconds of each to keep, the transitions, the music, image overlays and texts, each with its start, end, template, size and position, and the export settings. The script creates a project, imports the clips, sets the canvas ratio, cuts every clip at the beat with Dividir and deletes the rest, adds transitions, the music, the overlays and the texts, and drags their ends to the planned times. It then exports and saves both the video and the `.trimo` project. `window.trimo` is used only to move the playhead and to wait for the editor's state. The script records the browser window to `assembly.mkv`, takes a screenshot after each stage and saves preview stills of every text, all in the plan's `shots` folder. Add `--no-export` for a dry run. The build goes to `work/duo-trimo/dist` unless `TRIMO_DEMO_DIST` is set.

## What is measured

Nothing is drawn by the app for the demo. A small init script counts `requestAnimationFrame` callbacks, draws the cursor and click ripple, and records the export start and completion; the recorder reads the counter and Chrome's process data from outside the page three times a second.

- **60 FPS · tiempo real** is the median of the page's `requestAnimationFrame` rate over the edit run, from the first cue to the final playback. The badge shows the measured median, rounded, and only says 60 when the median is at least 59.5. It doesn't measure the encoded clip's frame rate or preview presentation.
- **Tiempo real, sin acelerar** marks shots that play at capture speed. Every editing shot does; cuts between shots skip time but nothing is sped up.
- **Acelerado ×N** marks the export shot, which plays N times faster than the capture.
- The end card's lines describe the setup: the imported clips are 3840 × 2160, the editor's UI frame rate is the badge's measurement, the app runs in a browser tab, and the project's own code is TypeScript (a bundled third-party WebAssembly library handles audio time stretching).
