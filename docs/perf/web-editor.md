# Web editor

`/editor/$projectId` wires the [web engine](web-engine-phase1.md), the [canvas timeline](web-timeline.md) and the editor store into one editor: the preview plays the project, the timeline scrubs and edits it, and the playhead, zoom and undo steps survive a reload. In three runs on the Intel desktop, every budget below held, React committed nothing during playback, and the scrub settled in at most 94 ms.

## Results

Three runs of `bun run bench:editor --headed`, each importing three 5 s 1080p30 H.264 clips with AAC tones plus an 8 s AAC file, then waiting for the three proxies.

| Measure | Run 1 | Run 2 | Run 3 | Budget on the low laptop |
| --- | ---: | ---: | ---: | --- |
| Open a project: click on its card to the timeline's first frame (ms) | 134 | 138 | 150 | 500 |
| Reload the editor: `reload()` to the timeline's first frame (ms) | 270 | 204 | 226 | First load: 1.5 s cold, 500 ms warm |
| Play after click: click to the first frame past 20 ms (ms) | 108 | 112 | 120 | 150 |
| React commits during 3 s of playback | 0 | 0 | 0 | 0 |
| Long tasks during 3 s of playback | 0 | 0 | 0 | 0 |
| Scrub settle, p50 / max of 12 gestures (ms) | 53 / 94 | 46 / 67 | 45 / 46 | 100 |
| Scrub settle, released past the end (ms) | 57 | 45 | 45 | 100 |

Every run also checked the flow end to end:

- The `AudioContext` was `running` after the click, and the timecode read `00:03:09`–`00:03:10` after 3 s of playback.
- `L` played for 1 s and `K` stopped it; `J J` then shuttled back at 2x for 0.5 s, about 1 s of timeline.
- `S` on the timeline split a clip (3 → 4 clips) and `Ctrl+Z` undid it (4 → 3).
- `End`, then a click back at about a fifth of the ruler with `Space` pressed as soon as the host received that seek, played from the click.
- After a click on the ruler at `00:13:27` and a reload, the timecode read `00:13:27` again and the preview showed the third clip's frame.
- The timeline drew real thumbnails from the proxies and the waveform of the audio clip.

## Design

- **Preview.** `preview-surface.ts` creates the canvas itself, so React's double effects in development never transfer one canvas twice. It sizes the canvas to the project's aspect inside the panel, and a `device-pixel-content-box` `ResizeObserver` passes its exact device pixels to `engine.resize`. The engine module loads with `import()`, so the timeline never waits for it. Every store change calls `setTimeline(toEngineTimeline(project), sources)`, and the engine applies it incrementally.
- **Sources.** Video plays the proxy once it exists and the original until then ([ADR 3](../adr/0003-proxy-media.md)); audio always plays the original. While a file is still being read from OPFS, the preview keeps its previous timeline instead of mapping the file to a URL the engine would fetch. A file that failed to load maps to an empty `Blob`, so its segment shows the background.
- **One playhead writer.** The playhead is one seqlocked `SharedArrayBuffer` cell, and only the timeline worker writes it. During playback the worker copies the engine's clock into it on each of its frames. A scrub, an arrow key or a host seek (`J`/`L` shuttle, `Home`, `End`) stops the copying in the same thread before the worker writes, so two writers never race the seqlock. The host pauses the engine when the timeline reports a seek.
- **Seeks.** The host sends the engine the first seek of a gesture at once, then at most one per animation frame, always the latest. `play` sends any pending seek first, so playback starts where the playhead is. The engine's clock only shows a seek on the engine worker's next frame, so `play` starts the engine, and the timeline starts copying the clock, only once the clock reads the last seek's time (or after six frames, if the engine clamped it): until then the old clock would pull the playhead back to where it was, and the engine would rewind to 0 from a stale end position.
- **No React during playback.** The timecode is an `<output>` whose text a `requestAnimationFrame` loop updates, and only when the frame number changes. The loop runs while playing, shuttling or settling, then stops. The play button re-renders on play and pause only.
- **Edits.** `onCommit(op)` applies the timeline's operation with `edit`, one history entry per gesture. Undo and redo (`Ctrl/Cmd+Z`, `Ctrl/Cmd+Shift+Z`) are the editor's shortcuts and go through the same store, and the timeline and preview both receive the resulting project. The timeline reports when a gesture starts and ends, and the save queue holds any save that falls due until it ends, so autosave never writes mid-gesture.
- **Thumbnails and waveforms.** A media worker in `packages/web-engine` (`createMediaWorker`) decodes 160 px thumbnails from the proxy, or the original until the proxy exists. It batches each asset's requests in time order through Mediabunny's `CanvasSink` and computes 50 peaks per second from the original's audio. The timeline worker reaches it over a `MessagePort`, so neither requests nor bitmaps pass through the main thread. Every request gets a reply, with `null` when the frame can't be decoded or the asset has no media: the host lists loading assets as `null`, and the worker answers at once for an asset outside the list, a missing file or one that left the project. The timeline then frees the slot and doesn't ask again, and caps one asset at 12 of its 48 slots, so a broken or slow file can no longer block every thumbnail.
- **Session.** The playhead (when it settles) and the zoom and scroll (300 ms after they stop changing) go to `projects/<id>.session` within a second. Opening the project restores them, with the playhead clamped to the project's length. A missing or damaged file opens at the start.

## Method and environment

The machine and browser are the ones in [Phase 1](web-engine-phase1.md#method-and-environment): an Intel Core Ultra 7 255U with Arrow Lake-U graphics, CachyOS Linux, Chrome 158.0.8127.107 headed under Playwright with ANGLE OpenGL. Other agents' jobs ran at the same time, at a load average of 4 to 5. These are desktop numbers; the budgets are for a low-end laptop.

`apps/web/bench/editor.ts` makes a production build with `VITE_EDITOR_BENCH=true` and serves it with `vite preview` (COOP/COEP). That flag only exposes the engine and the editor store on `window` and lets the timeline worker answer its stats channel.

- **Open** runs from a timestamp taken just before the click on the project card to the timeline worker's first drawn frame, which the worker reports with `performance.timeOrigin`.
- **Play after click** runs from just before the click on Play to the first frame the engine submits past 20 ms of timeline. Video waits for the audio clock to reach the speaker, so this includes the output latency.
- **Scrub settle** runs from the last `pointermove` of a 40-step drag on the ruler to the engine's first submitted frame for the last seek request.
- **React commits** come from a stub `__REACT_DEVTOOLS_GLOBAL_HOOK__` installed before the app loads; **long tasks** from a `longtask` `PerformanceObserver`.

## Reproduce

From `apps/web`, with workspace dependencies installed and FFmpeg on the `PATH` for the fixtures. `TRIMO_CHROMIUM_PATH` must point to a system Chrome: Playwright's Chromium has no H.264 decoder, so the bench stops without it.

```sh
TRIMO_CHROMIUM_PATH=/opt/google/chrome/chrome bun run bench:editor --headed
```

## What's left

- Measure on the low-end laptop from `docs/performance.md`.
- `L` beyond 1x and `J` shuttle by seeking, without audio; the engine plays only forward at 1x.
- The editor ignores the engine's `onError`; missing media and a lost GPU show no message yet.
