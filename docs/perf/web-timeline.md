# Web timeline

## Design

The web timeline (`apps/web/src/editor/timeline/`) draws on an `OffscreenCanvas` with Canvas 2D in a dedicated worker, the web's counterpart to the Skia `Picture` on mobile ([ADR 8](../adr/0008-web-app.md)).

- The worker owns the view: scroll, zoom, vertical scroll, hover, selection highlight and the gesture in progress. It hit-tests, snaps, auto-scrolls at the edges and redraws on its own `requestAnimationFrame`, only on frames where something changed.
- Three layers, so a moving playhead or pointer never redraws the clips: the clip canvas; a transparent canvas above it for the hover mark and the snap guide, cleared only where they were; and the playhead, a DOM element the main thread moves with `transform` when the worker posts a new x. The compositor moves it without raster, during playback and scrubbing ([web import](web-import.md#steady-playback)).
- The main thread only forwards pointer, wheel and key events (`create-timeline.ts`). Nothing in a scroll, zoom, scrub or drag reaches React.
- The playhead is a seqlocked `SharedArrayBuffer` cell (`playhead.ts`), and the worker is its only writer. It writes it while scrubbing and posts `seek`. During playback it copies the engine's clock into it on each frame, and stops copying before any seek of its own or the host's (`seek` command), so the seqlock never has two writers ([web editor](web-editor.md#design)).
- A gesture commits once, on release: the worker applies the core operation to its own copy, so the next frame shows the result, then posts one `TimelineOp`. The host applies it with `applyTimelineOp` as one history entry and passes the new project back.
- Thumbnails (160 px wide) and waveform peaks come over a `MessagePort` from the engine's media worker, so they skip the main thread; the demo answers on the same port with stubs (`media.ts`). Measured peaks are saved as `proxies/<assetId>.v1.peaks` in OPFS, so reopening a project reads them instead of decoding the audio; a file that is damaged or belongs to other media is measured again. The worker caches thumbnails, asks for at most 24 per frame, 48 in flight and 12 per asset, and draws the closest cached one while a request is pending. A thumbnail that can't be decoded comes back as `null`, frees its slot and isn't asked for again. The host lists every asset in `setSources`, with `null` while its file is still loading: requests for a loading asset wait, and requests for an asset missing from the list (its file is gone, or it left the project) are answered with `null` at once, so they never hold a slot.

## Method

`apps/web/bench/timeline.ts` makes a production build with the demo flag (`VITE_TIMELINE_DEMO=true`), serves it with `vite preview` (COOP/COEP), creates an empty project from the home page so the editor route opens a real project, and drives the editor at 1366 × 768. The demo flag swaps that project's timeline for the demo one. The project is `demoProject()`, with 50 main clips, 8 transitions, 3 overlays, 2 audio clips with waveforms, 3 texts, 2 filter segments and 4 markers, about 4 min 45 s long.

Each scenario lasts 10 s, with one input event every 16 ms through CDP:

- **Scrub drag on the ruler**: press on the ruler and sweep 80% of the width back and forth.
- **Clip reorder drag with edge scrolling**: lift a main clip and sweep it to both edges so the view auto-scrolls and every clip shifts each frame. Escape cancels it before release.
- **Ctrl+wheel zoom**: alternate zooming in and out under the pointer, crossing the ruler's frame, second and minute steps.
- **Trackpad horizontal scroll**: horizontal wheel deltas back and forth.

What each column measures:

- **React commits**: a stub `__REACT_DEVTOOLS_GLOBAL_HOOK__` installed before the app loads counts `onCommitFiberRoot`, from the first input event to the last.
- **Long tasks**: a `longtask` `PerformanceObserver` on the main thread.
- **Dropped frames**: gaps between `requestAnimationFrame` callbacks, counted as `round(gap / median gap) - 1`, on the main thread and in the render worker. The worker's numbers come over a `BroadcastChannel` that only demo builds open.
- **Draw p99**: the time the worker spends drawing a frame.

```sh
cd apps/web
bun run bench:timeline            # one run
bun run bench:timeline --cpu=4    # 4x CPU throttling on the main thread
bun run --cwd ../../packages/web-audio build:stretch
TRIMO_CHROMIUM_PATH=/opt/google/chrome/chrome systemd-run --user --scope -q -p AllowedCPUs=4-7 -p CPUQuota=200% bun bench/timeline.ts --headed
```

The timeline bench uses Playwright Chromium headless by default. It enables WebGPU and SwiftShader so Chrome can supply a software adapter for the editor's startup check. Set `TRIMO_CHROMIUM_PATH` to use a system browser, and pass `--headed` to render in a visible window. The systemd scope limits the whole browser to CPUs 4–7 and two cores of CPU time. CDP's `--cpu=4` slows only the main thread. The editor and engine benches need a system Chrome for H.264; see [Web editor benchmarks](web-editor.md#reproduce). With the SwiftShader adapter the preview engine starts and renders in software next to the timeline, so these results are not comparable with runs from before this change, when the engine stayed idle.

## Results

These runs used Playwright Chromium 141.0.7390.37 on a laptop with an Intel Core Ultra 7 255U (14 threads) while other jobs were running, at a load average of 5 to 10. That is faster than the low-end laptop in `docs/performance.md`. The headless browser draws Canvas 2D in software and runs at 60 Hz.

| Scenario | React commits | Long tasks | Dropped frames, main | Dropped frames, worker | Longest worker gap | Draw p99 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Scrub drag on the ruler | 0 | 0 | 0 / 603 | 0 / 602 | 16.7 ms | 2.4 ms |
| Clip reorder drag | 0 | 0 | 0 / 602 | 0 / 602 | 16.7 ms | 2.4 ms |
| Ctrl+wheel zoom | 0 | 0 | 1 / 601 | 2 / 600 | 33.3 ms | 2.2 ms |
| Trackpad scroll | 0 | 0 | 0 / 602 | 0 / 602 | 16.7 ms | 2.9 ms |

- **React commits**: 0 in every scenario and every run.
- **Busier runs**: in a run at load average 9.7, the first scenario after page load had 2 long tasks on the main thread and dropped 12 frames there and 23 in the worker, with a longest gap of 83 ms. The other three scenarios dropped at most 2 frames.
- **4x CPU throttling**: no frames were dropped in any scenario. Chromium throttles only the main thread, which does nothing but forward events here.
- **Dropped frames**: the worker draws a frame in under 3 ms at p99 (7 ms at worst under load). Its few single-frame drops land on the same frames as the main thread's, so they come from the machine being busy, not from drawing.

After the playhead moved to its own layer (load average 1.6–3, same machine), the four scenarios still dropped no frames on either thread, with draw p99 of 2.5, 3.0, 2.4 and 2.4 ms. The scrub drag redrew the clip canvas once in 10 s instead of on every frame.

### Benchmark with the WebGPU startup check

The original headless launch returned no adapter from `navigator.gpu.requestAdapter()`. The compatibility screen appeared before the bench could click New project. With the adapter enabled, all four scenarios ran in headless Chromium 141 with CDP's 4× throttle and in headed Chrome 159 with the two-core systemd quota.

| Scenario | CDP drops, main / worker | CDP worker draw p99 | Quota drops, main / worker | Quota worker draw p99 |
| --- | ---: | ---: | ---: | ---: |
| Scrub drag on the ruler | 6 / 9 | 1.72 ms | 0 / 4 | 1.96 ms |
| Clip reorder drag | 14 / 15 | 3.90 ms | 53 / 64 | 2.14 ms |
| Ctrl+wheel zoom | 0 / 0 | 2.59 ms | 1 / 9 | 3.28 ms |
| Trackpad scroll | 0 / 0 | 2.48 ms | 0 / 1 | 1.57 ms |

The headless scrub recorded eight React commits and one 61 ms long task. The other scenarios and all four headed scenarios recorded zero commits and zero long tasks. During the headed reorder, the median worker interval was 15.4 ms and the longest worker gap was 42.3 ms. The dropped-frame estimate uses the median interval as its reference.

## What's left

- Measure on the low-end laptop from `docs/performance.md`, headed with GPU rasterization, and at 120 Hz.
