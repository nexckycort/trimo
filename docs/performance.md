# Performance budgets

Trimo must feel instant on low- and mid-range phones. These budgets are requirements, not goals: a change that breaks one is a bug.

## Reference devices

- **Low**: an Android phone with 4 GB of RAM and an entry-level SoC (Galaxy A1x, Moto G-series, Redmi 1x class).
- **Mid**: an Android phone with 6–8 GB of RAM (Galaxy A5x class) and an iPhone two generations old.

Measure on a release build, never on a debug build or a simulator.

## Budgets

| What | Budget on the low device |
| --- | --- |
| Timeline scroll, fling, pinch | Every frame at the display refresh rate; 0 dropped frames in a 10 s drag |
| Scrubbing | The preview shows the frame under the playhead within 100 ms of stopping |
| Play after tap | Audio and video start within 150 ms |
| Split, delete, undo | The timeline reflects it in the next frame |
| Cold start to the projects list | Under 1.5 s |
| Open a project | Under 500 ms to an interactive timeline |
| Memory while editing a 10-clip 1080p project | Under 400 MB |

## Where they stand

Measured on 2026-12-05 with the suite below. The Galaxy A06 is the reference; the Xiaomi 11T Pro is a high-end phone and only shows what fails even with a fast chip.

| Budget | Galaxy A06 ([baseline](perf/2026-12-05-baseline.md)) | Xiaomi 11T Pro, high-end ([run](benchmarks/android-2026-12-05.md)) |
| --- | --- | --- |
| Timeline scroll, fling, pinch: 0 dropped frames | **Fail**: 44 fps of 60 in a drag | **Fail**: 48 fps of 60 in a drag; long gaps whose cause is not established |
| Scrubbing: within 100 ms | **Fail**: 337 ms (734 ms layered) | **Fail**: 310 ms (455 ms layered) |
| Play after tap: within 150 ms | Pass: 13 ms | Pass: 15 ms |
| Split, delete, undo: the next frame | **Fail**: 38 ms to the timeline's commit | **Fail**: 45 ms |
| Cold start: under 1.5 s | **Fail** without the baseline profile (3.0 s), pass with it (1.3 s) | Pass: 614 ms |
| Open a project: under 500 ms | **Fail** on the first open (1015 ms), pass warm (98 ms) | Pass: 167 ms, 70 ms warm |
| Memory: under 400 MB | Pass: 342 MB (375 MB layered) | Pass: 304 MB (319 MB layered) |

The [29 December A06 measurements](perf/2026-12-29-a06.md) cover the timeline picture cache, virtualized toolbar and deferred panels through `2ed23c8f`. The table above preserves the original baseline.

## Rules that keep them

- Gestures, the playhead and timeline drawing run on the UI thread; they never wait on JS or React (see AGENTS.md).
- No allocation per frame in worklets or native time loops: Skia paints are created once, native events reuse their objects.
- Preview plays proxies ([ADR 3](adr/0003-proxy-media.md)) and renders at the view's pixel size, never at the export size.
- Background work (proxies, thumbnails) runs one job at a time so it never competes with playback. Only while the phone editor waits in the optimizing dialog are two proxies built at once.
- Thumbnails are small (160 px) and decoded off the UI thread.

## Web

The web editor ([ADR 7](adr/0007-web-engine.md)) has the same budgets, measured in Chrome on a **low-end laptop**: 4 cores, integrated GPU, 8 GB of RAM (an Intel Core i3 with UHD graphics or a mid-range Chromebook), on a production build.

| What | Budget on the low laptop |
| --- | --- |
| Timeline scroll, zoom and playhead | Every frame at the display refresh rate; 0 dropped frames in a 10 s drag |
| Scrubbing | The preview shows the frame under the playhead within 100 ms of stopping |
| Play after click | Audio and video start within 150 ms |
| Split, delete, undo | The timeline reflects it in the next frame |
| First load to the projects list | Under 1.5 s on a cold cache, under 500 ms warm |
| Open a project | Under 500 ms to an interactive timeline |
| Audio | No underrun during playback while the main thread is busy |
| Memory while editing a 10-clip 1080p project | Under 1 GB for the tab |

- Decoding, composition and audio never run on the main thread; a long task in React can't drop a frame or a sample.
- No allocation per frame in the render worker or per quantum in the audio worklet; every `VideoFrame` is closed as soon as it's drawn.
- Proxy generation keeps up to three frames in flight and eight decode requests queued while the preview is idle, and one of each while it plays or scrubs. It spaces requests by at least 125 ms while active high-resolution video or a late preview frame needs Chrome's shared software decode thread. [Web import results](perf/web-import.md#playback-under-a-two-core-cpu-quota)
- The bench pages in `packages/web-engine/bench` and `packages/web-audio/bench` measure these numbers; results go to `docs/perf/`.

## How to measure

Budgets are measured on physical phones with the Macrobenchmark suite in `apps/mobile/benchmark`. It drives the release build like a user would and reads every number from a Perfetto trace, so nothing is timed by the test's own clock.

How to build it and run it on an emulator, a USB phone (including Xiaomi phones that refuse injected input), CI and Test Lab, and how to read its output, is in [`apps/mobile/benchmark/README.md`](../apps/mobile/benchmark/README.md). Device problems and their fixes are in its [troubleshooting guide](../apps/mobile/benchmark/TROUBLESHOOTING.md).

```sh
scripts/bench/testlab.sh                                   # build both APKs, run on a Galaxy A06, download and summarize
TRIMO_PERF_DEVICES="a06:35 RE58C2:35 a35x:34" scripts/bench/testlab.sh   # all three phones (model:API level)
TRIMO_PERF_APKS=<dir> scripts/bench/testlab.sh             # APKs already built, e.g. from CI
TRIMO_PERF_TESTS="class com.vornway.trimo.benchmark.TrimoBenchmark#t03_coldStart" scripts/bench/testlab.sh
```

- The phones come from [Firebase Test Lab](https://firebase.google.com/docs/test-lab) (project `trimo-perf`): by default the Galaxy A06, a low device. Before a release or to record a baseline, add the realme C53 (low) and the Galaxy A35 (mid) with `TRIMO_PERF_DEVICES`; each phone spends one of the day's runs. `gcloud firebase test android models list --filter=form=PHYSICAL` lists the rest. The free plan allows a handful of physical-device runs a day, so a run covers every scenario at once.
- Labelling a pull request `benchmark`, or pushing a `bench/**` branch, makes CI build its APKs (`.github/workflows/benchmark-apks.yml`); download them with `gh run download` and pass the folder as `TRIMO_PERF_APKS`.
- Results land in `scripts/bench/results/<run>/`: `summary.md` (median, min and max per metric and phone), one `*-benchmarkData.json` per phone and a `.perfetto-trace` per iteration, which opens in [ui.perfetto.dev](https://ui.perfetto.dev).
- Record a baseline in `docs/perf/` and compare a change against it on the same phone model.

### What the suite runs

The suite opens two projects that `scripts/bench/make-project.ts` generates and packs as `.trimo` files into the benchmark APK: `Bench simple` (ten 1080p clips, 40 s) and `Bench layered` (five clips with dissolves, a video overlay and two texts).

| Scenario | Metric | Budget it answers |
| --- | --- | --- |
| `t01_importProject` | `importMaxMs`, `proxy*` (one section per proxy), `backgroundWorkMs` until the app is idle | Proxy generation |
| `t03_coldStart` | `projectsListMs` (launch to the projects list rendered); `timeToInitialDisplayMs` is the first frame | Cold start to the projects list |
| `t13_coldStartCompiled` | The same with the baseline profile compiled, as an install from the store gets | Cold start to the projects list |
| `t04_openProjectAfterLaunch`, `t05_openProjectWarm` | `openProjectMaxMs` (tap to the editor mounted), `previewReadyMaxMs` (first preview frame) | Open a project |
| `t06_timelineDrag`, `t07_timelineFling`, `t07b_timelinePinch` | `timelineDroppedFrames`, `timelineFps`, `timelineFrameP99Ms`; `pssMb` | Timeline scroll, fling and pinch; memory |
| `t08_scrubSettle` | `scrubSettleMs` (the finger stopping to the last seek's frame), `scrubSeekAvgMs` | Scrubbing |
| `t09_playAfterTap` | `playTapMaxMs` + `playStartMaxMs` (tap to the player playing) | Play after tap |
| `t09b_playAfterScrub` | `playTapMaxMs` + `playStartMaxMs` on tapping Play immediately after a scrub | Play after tap |
| `t10_splitDeleteUndo` | `editMaxMs` (store change to the timeline's commit), `previewApplyMaxMs` | Split, delete, undo |
| `t11_layeredScrub` | The drag and settle metrics on the layered project | Scrubbing with layers |
| `t12_export` | `exportMaxMs` for the 40 s project at its default settings | Export throughput |

- The timeline is a Skia `SurfaceView`, which the platform's frame metrics don't see, so `timelineDroppedFrames` counts the gaps between its buffer swaps on the UI thread during the drag.

## Audio mix analysis

The mix check (`Analizar mezcla`) runs the whole timeline through the export mixer without writing a file. It reads every source twice as fast as realtime or better; measured on a release build, on the Xiaomi 11T Pro (high-end, so it only shows what fails even with a fast chip), with a 10-minute project of two mono AAC tracks:

| | Time | Readings |
| --- | --- | --- |
| Before | 91 s | `-25.8 LUFS`, `-15.3 dBTP`, `0.1 LU` |
| After | 6.4 s | identical |

What got the time down, in order of impact:

- The analyzer feeds audio-only items (`removeVideo`), so no video frames are ever decoded.
- The patched Media3 batches consecutive AAC samples into one MediaCodec input buffer, up to 16 in stereo and never over 8 KB (`media3-patch/batch-audio-decode.patch`): queueing an input buffer costs a binder round-trip, which used to dominate. Only the AOSP Codec2 software decoder batches, and the decoded PCM is bit-identical within those limits; past them it fails or drops audio.
- The true-peak interpolation and the meter's input conversion lost their per-sample allocations.

The analyzer must keep matching the export mixer exactly, so the readings stay identical; the parity fixtures in `apps/mobile/modules/trimo-engine/fixtures/loudness-parity.txt` and `apps/mobile/modules/trimo-engine/loudness-parity.test.ts` pin the meter, and the mix e2e (`apps/mobile/e2e/tests/mix-check.e2e.ts`) pins the flow.

### Baseline profile

`apps/mobile/baseline-prof.txt` lists the classes and methods the app uses to start and to open the editor; the build compiles them ahead of time, so the first launches don't run interpreted code. `t13_coldStartCompiled` measures the cold start with it installed, `t03_coldStart` without.

Collect it again after a dependency upgrade or a large change to startup, from a build without R8 (the profile must carry real names):

```sh
scripts/android-build.sh :app:assembleRelease :benchmark:assembleRelease -Ptrimo.benchmark -Pandroid.enableMinifyInReleaseBuilds=false
TRIMO_PERF_TESTS="class com.vornway.trimo.benchmark.BaselineProfileGenerator" TRIMO_PERF_DEVICES="MediumPhone.arm:34" TRIMO_PERF_APKS=<dir> scripts/bench/testlab.sh
cp <results>/**/BaselineProfileGenerator_generate-startup-prof.txt apps/mobile/baseline-prof.txt
```

### Trace sections

The app marks what the suite measures with `trimo:` trace sections: `EngineTrace` in the engine (`timeline`, `seek`, `scrub-settle`, `play`, `proxy`, `export`) and `TrimoEngine.traceBegin`/`traceEnd` from JS (`open-project`, `edit`, `import`, `play-tap`). They cost nothing unless a trace is recording. On iOS they are signposts for Instruments.

### By hand

- Android: Perfetto with the app's sections (`atrace_apps: "com.vornway.trimo2"`); `scripts/bench/trace-drag.sh` records one timeline drag.
- iOS: Instruments, Animation Hitches and Time Profiler.
- React: the React Native DevTools profiler to confirm no component renders during a drag or playback.
