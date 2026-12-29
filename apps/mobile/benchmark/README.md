# Android benchmark suite

This module is the Android Macrobenchmark suite that measures the budgets in [`docs/performance.md`](../../../docs/performance.md) on a release build. It drives the app the way a user would: it launches it, imports a project, opens it, drags the timeline, plays and exports. Every number comes from a Perfetto trace recorded during the run, never from the test's own clock.

This guide covers how the suite works, how to build it, and how to run it on an emulator, a USB phone, CI and Firebase Test Lab. Three pages sit next to it: [PHONE.md](PHONE.md), the step-by-step run on a USB phone; [RESULTS.md](RESULTS.md), how to read the output; and [TROUBLESHOOTING.md](TROUBLESHOOTING.md), device problems and their fixes. Read the last one before a run on a Xiaomi or any other MIUI/HyperOS phone.

## How it works

- `build.gradle`: A `com.android.test` module, self-instrumenting, aimed at `:app`. Only the `release` variant exists. It is debuggable and signed with the debug key; the app it measures is the real release build.
- `TrimoBenchmark.kt`: The scenarios, run in name order (`@FixMethodOrder(NAME_ASCENDING)`).
- `Editor.kt`: Finds controls by accessibility label, opens projects, drags the timeline, waits for the app to go idle and reads PSS.
- `Touch.kt`: Sends timeline drags and pinches as `MotionEvent`s through `UiAutomation`.
- `Metrics.kt`: `TraceMetric`s that read the app's `trimo:` trace sections and the `bench:gesture` window from the trace.
- `TimelineFrames.kt`: The timeline frame metric, read from SurfaceFlinger's events inside the `bench:drag` windows.
- `FixtureProvider.kt`: A content provider that serves the `.trimo` projects packed in the APK's assets, so the app imports them through its normal "open file" intent.
- `BaselineProfileGenerator.kt`: Collects `apps/mobile/baseline-prof.txt` (see [Baseline profile](../../../docs/performance.md#baseline-profile)).

The module is not part of the normal Android build. `app.config.ts` (`withBenchmark`) appends it to the generated `settings.gradle` when `expo prebuild` runs, and Gradle only includes it when it gets `-Ptrimo.benchmark`. The store build never contains any benchmark code.

The app marks what the suite measures with `trimo:` trace sections: `EngineTrace` on the native side and `TrimoEngine.traceBegin`/`traceEnd` from JS. They cost nothing unless a trace is recording. The app's manifest is `profileable` by the shell, so Perfetto can trace a release build.

### The test projects

`scripts/bench/make-project.ts` encodes ten 4 s 1080p30 H.264 clips with `ffmpeg`, builds two projects with `core` and writes them as stored zip archives into `src/main/assets/` (git-ignored):

- `bench-simple.trimo`, shown as **Bench simple**: the ten clips, 40 s on the main track.
- `bench-layered.trimo`, shown as **Bench layered**: five clips with dissolves, a video overlay and two texts.

Nothing is pushed to the phone for the suite: the projects travel inside the benchmark APK. `t01` and `t02` import them, and every later scenario opens them from the projects list. That is why the suite only works as a whole, in order. Run alone on a fresh install, `t04` fails because no project exists yet.

`scripts/bench/make-fixtures.sh` and `push-fixtures.sh` are a separate media set (4K HEVC, rotated, VFR, low bitrate, a 12 MP photo) for the by-hand scripts. `push-fixtures.sh` copies it to `/sdcard/Movies/trimo-bench` and `/sdcard/Pictures/trimo-bench` and asks MediaStore to scan it. The Macrobenchmark suite doesn't use it.

## Scenarios

| Test                         | Iterations | What it measures                                                                                                                         | Main metrics                                                                                               |
| ---------------------------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `t01_importProject`          | 1          | Importing Bench simple through the open-file intent, then waiting up to 120 s for the app to go idle                                     | `importMaxMs`, `previewReadyMaxMs`, `proxyMaxMs`/`proxyCount` (one section per proxy), `backgroundWorkMs`  |
| `t02_importLayeredProject`   | 1          | The same for Bench layered                                                                                                               | `importMaxMs`, `previewReadyMaxMs`                                                                         |
| `t03_coldStart`              | 8          | Cold start to the projects list, with the app's code not precompiled                                                                     | `projectsListMs` (launch to `reportFullyDrawn`), `timeToInitialDisplayMs`                                  |
| `t04_openProjectAfterLaunch` | 3          | Tapping a project right after a fresh launch                                                                                             | `openProjectMaxMs` (tap to editor mounted), `previewReadyMaxMs` (first preview frame)                      |
| `t05_openProjectWarm`        | 4          | Tapping a project when the editor was already open once                                                                                  | Same as `t04`                                                                                              |
| `t06_timelineDrag`           | 3          | Two 5 s drags across the timeline, then PSS                                                                                              | `timelineDroppedFrames`, `timelineFps`, `timelineDwellMs`, `timelineFrameP99Ms`, `scrubSeekAvgMs`, `pssMb` |
| `t07_timelineFling`          | 3          | Four short flings                                                                                                                        | The timeline frame metrics                                                                                 |
| `t07b_timelinePinch`         | 3          | Four two-finger pinches (zoom in and out)                                                                                                | The timeline frame metrics                                                                                 |
| `t08_scrubSettle`            | 6          | A 700 ms drag, then letting go                                                                                                           | `scrubSettleMs` (finger stops to the last seek's frame), `scrubSeekAvgMs`                                  |
| `t09_playAfterTap`           | 5          | Tapping Play, then Pause                                                                                                                 | `playTapMaxMs` + `playStartMaxMs` (tap to the player playing)                                              |
| `t10_splitDeleteUndo`        | 4          | Select clip, Split, Delete, Undo, Undo                                                                                                   | `editMaxMs` (store change to the timeline commit), `previewApplyMaxMs`                                     |
| `t11_layeredScrub`           | 3          | Drags and a settle on Bench layered, then PSS                                                                                            | The drag and settle metrics, `pssMb`                                                                       |
| `t12_export`                 | 1          | Exporting Bench simple at the default settings, up to 10 min                                                                             | `exportMaxMs`, `exportSaved` (1 when "Saved to gallery" showed)                                            |
| `t13_coldStartCompiled`      | 8          | Cold start with the baseline profile compiled, as a store install gets it. Skipped unless the run passes `-e trimo.baselineProfile true` | Same as `t03`                                                                                              |

Pinch on the ruler so the main track mute button cannot intercept a finger. The pinch metric rejects iterations with missing gestures, insufficient frames or video seeks during a gesture.

The timeline is a Skia `SurfaceView`, which the platform's frame metrics don't see. `TimelineFramesMetric` counts its frames where they reach the screen: the drops of the `BufferTX` counter SurfaceFlinger writes for the timeline's layer inside each `bench:drag` window. The frame period comes from the `VSYNC-app` counter, not from the refresh rate the display reports (the Xiaomi 11T Pro reports 60 Hz and runs at 57.1).

A gap of more than 1.5 periods between two latched frames is missing frames, and the metric says why:

- `timelineDroppedFrames`: Frames missing while the UI thread was working or had queued a buffer. This is the number the "0 dropped frames" budget is about.
- `timelineDwellMs`: Time without a frame while the UI thread was idle: the playhead sat snapped on a clip edge, or a pinch was at the zoom limit, so there was nothing to draw.
- `timelineActivationMs`: From the start of the drag to its first frame: the pan gesture's activation distance.
- `timelineTailMs`: From the last frame to the end of the window: the playhead clamped at the end of the timeline, or a fling that came to rest.
- `timelineFps`: `displayHz` scaled by the share of frames that were not dropped. Idle time doesn't lower it.
- `timelineFrameP99Ms`, `timelineFrameMaxMs`: Frame-to-frame times, without the idle gaps.
- `timelineDoublePresents`: Choreographer frames in which the UI thread presented the timeline twice.
- `previewFps`: Frames the video preview's layer showed per second of drag.
- `traceLostCpus`: CPUs whose kernel trace buffer overflowed. Anything above 0 makes the iteration's frame numbers invalid, and `summarize.ts` says so under its table.

The frame scenarios record with their own Perfetto config (`FRAMES` in `TrimoBenchmark.kt`): scheduling, graphics, input and view events only, with an 8 MB kernel buffer per CPU. Macrobenchmark's default config lost events on the Xiaomi's big cores, which showed up as frame gaps of 190–470 ms that never happened.

`scrubSettleMs` measures from the end of `bench:gesture` to SurfaceFlinger's last preview buffer latch for the final seek. The busiest SurfaceView is the timeline. A frame already shown at the stop costs zero. Holding still for 300 ms only matters if lifting the finger triggers another seek. Missing markers or a missing final frame invalidate the run.

A full pass takes about 25 minutes on a high-end phone. Test Lab gives it up to 45 minutes.

## Before any run

- **adb** with the device listed in `adb devices`. With more than one device, `export ANDROID_SERIAL=<serial>`.
- **Both APKs from the same build**: `app-release.apk` (package `com.vornway.trimo2`) and `benchmark-release.apk` (`com.vornway.trimo.benchmark`).
- **The right ABI**. Phones and Test Lab need arm64 (`arm64-v8a`); the local emulator needs `x86_64`. CI builds `armeabi-v7a,arm64-v8a` only.
- **English labels**. The suite looks for "Play", "Edit", "Split", "Saved to gallery" and so on. It also knows the Spanish "Reproducir"/"Pausar", but not the rest. On a phone in another language, set the app's language first: `adb shell cmd locale set-app-locales com.vornway.trimo2 --locales en-US`. Test Lab runs with `locale=en`.
- **A clean output folder**. Results go to `/sdcard/Android/media/com.vornway.trimo.benchmark/`. Empty it with `adb shell 'rm -f /sdcard/Android/media/com.vornway.trimo.benchmark/*'`. Don't delete the folder itself, see [Troubleshooting](TROUBLESHOOTING.md#troubleshooting).

## Get the APKs

### From CI (preferred)

`.github/workflows/benchmark-apks.yml` builds both APKs on a GitHub runner. It runs for a pull request labelled `benchmark`, for any pushed `bench/**` branch, and on demand. A `bench/**` branch is a throwaway branch to measure something without opening a PR.

```sh
git push origin HEAD:bench/my-experiment
export GH_TOKEN=$(gh auth token -u nexckycort)
gh run list --repo nexckycort/trimo --workflow benchmark-apks.yml --branch bench/my-experiment --limit 1
mkdir -p ~/.cache/trimo-perf/tmp
TMPDIR=~/.cache/trimo-perf/tmp gh run download <run-id> --repo nexckycort/trimo -n benchmark-apks -D ~/.cache/trimo-perf/my-experiment
```

The artifact is a zip of about 150 MB, kept for 14 days. Inside it the APKs are at `android/app/build/outputs/apk/release/app-release.apk` and `benchmark/build/outputs/apk/release/benchmark-release.apk`. `TMPDIR` matters on this machine: `/tmp` is a RAM-backed tmpfs, and `gh` stages the download there.

CI APKs are arm only. Every CI run signs them with a different key, so they can't update APKs from another CI run or from a local build (see [Signatures](#signatures)).

### Locally

Build locally only when CI can't do it, and only when nothing else heavy runs. On a 30 GB machine, an emulator plus a Gradle build plus the C++ compile of the native modules runs out of memory, and `systemd-oomd` starts killing processes. Check first, build once, and stop the daemon afterwards:

```sh
pgrep -fa GradleDaemon; pgrep -fa qemu-system; free -g   # nothing running, at least 6 GB free

bun scripts/bench/make-project.ts                        # needs ffmpeg; writes src/main/assets/*.trimo
cd apps/mobile && pnpm exec expo prebuild --platform android --no-install
cd android
GRADLE_OPTS='-Dorg.gradle.jvmargs="-Xmx4g -XX:MaxMetaspaceSize=1g" -Dorg.gradle.workers.max=2 -Dtrimo.cmakeJobs=2' \
  ./gradlew :app:assembleRelease :benchmark:assembleRelease -Ptrimo.benchmark \
  -PreactNativeArchitectures=arm64-v8a --no-daemon      # x86_64 for the emulator
./gradlew --stop
```

The APKs land in `apps/mobile/android/app/build/outputs/apk/release/` and `apps/mobile/benchmark/build/outputs/apk/release/`. Leaving out `make-project.ts` builds a benchmark APK without projects, and `t01` then fails with "The editor did not open".

### Signatures

Both release APKs are signed with a debug key. Your machine's key is not CI's, and each CI runner makes a new one. Installing over an APK with another signature fails with `INSTALL_FAILED_UPDATE_INCOMPATIBLE`. When you switch between CI and local APKs, or between two CI runs, uninstall both packages first:

```sh
adb uninstall com.vornway.trimo.benchmark
adb uninstall com.vornway.trimo2
```

Uninstalling the app deletes its projects. That is fine, because `t01` and `t02` import them again.

## Run on the emulator

The emulator is only good for checking that the harness works. Its software H.264 decoder dominates the CPU, so decoding, scrubbing and frame numbers from it don't count against any budget.

1. Build `x86_64` APKs locally. CI's arm APKs fail with `INSTALL_FAILED_NO_MATCHING_ABIS`.
2. Install them, set the language, and empty the output folder:

   ```sh
   adb install -r apps/mobile/android/app/build/outputs/apk/release/app-release.apk
   adb install -r apps/mobile/benchmark/build/outputs/apk/release/benchmark-release.apk
   adb shell cmd locale set-app-locales com.vornway.trimo2 --locales en-US
   adb shell 'rm -f /sdcard/Android/media/com.vornway.trimo.benchmark/*'
   ```

3. Run the suite. `EMULATOR` must be in `suppressErrors`, or Macrobenchmark refuses to run:

   ```sh
   adb shell am instrument -w \
     -e class com.vornway.trimo.benchmark.TrimoBenchmark \
     -e androidx.benchmark.suppressErrors EMULATOR,LOW-BATTERY \
     -e androidx.benchmark.dropShaders.enable false \
     com.vornway.trimo.benchmark/androidx.test.runner.AndroidJUnitRunner
   ```

   For one scenario, use `-e class com.vornway.trimo.benchmark.TrimoBenchmark#t03_coldStart` (comma-separate several). Include `t01` when the app was just installed.

4. [Read the results](RESULTS.md).

UiAutomation takes one client at a time. Argent and the e2e suite both use it, so stop them before a run (`adb shell am force-stop com.argent.androiddevtools`). The local emulator is often in use by another agent, so check before you take it.

## Run on a USB phone

A phone gives real decoder and GPU numbers. [PHONE.md](PHONE.md) has the full procedure. In short:

1. Turn on USB debugging (and Install via USB on MIUI), install both APKs with `adb install`, set the app to English and empty the output folder.
2. On a phone that refuses injected input (Xiaomi and other MIUI/HyperOS phones), have the owner switch on the **Trimo benchmark gestures** accessibility service.
3. Start the whole suite in **one pass**, **detached** on the device with `nohup`, so an adb or host disconnect can't kill it. With the gesture service, add `--no-restart` and start from a fresh process.
4. Pull the output folder and summarize it.

## Run on Firebase Test Lab

`scripts/bench/testlab.sh` runs the suite on Test Lab's physical phones, downloads the results and summarizes them. Test Lab phones allow input injection, so no accessibility service is needed.

```sh
TRIMO_PERF_APKS=~/.cache/trimo-perf/my-experiment scripts/bench/testlab.sh   # APKs from CI
TRIMO_PERF_DEVICES="a06:35 RE58C2:35 a35x:34" TRIMO_PERF_APKS=<dir> scripts/bench/testlab.sh  # three phones (model:API)
TRIMO_PERF_TESTS="class com.vornway.trimo.benchmark.TrimoBenchmark#t03_coldStart" TRIMO_PERF_APKS=<dir> scripts/bench/testlab.sh
```

- `TRIMO_PERF_APKS` (default: empty: build both APKs locally first): Folder with `app-release.apk` and `benchmark-release.apk`, searched recursively
- `TRIMO_PERF_DEVICES` (default: `a06:35`, the Galaxy A06): use `a06:35 RE58C2:35 a35x:34` to add the realme C53 (low) and the Galaxy A35 (mid)
- `TRIMO_PERF_TESTS` (default: the whole `TrimoBenchmark` class): Test Lab `--test-targets`
- `TRIMO_PERF_TIMEOUT` (default: `45m`): Per device
- `TRIMO_PERF_OUT` (default: `scripts/bench/results/<run>/`): Where results land
- `TRIMO_PERF_PROJECT` (default: `trimo-perf`): Firebase project
- `GCLOUD` (default: `gcloud` on `PATH`, else `~/.local/opt/google-cloud-sdk/bin/gcloud`): gcloud binary

The script runs in English and portrait, passes `trimo.baselineProfile=true`, and pulls `/sdcard/Android/media/com.vornway.trimo.benchmark` from each phone.

- **Quota.** The project is on the free Spark plan, which allows about five physical-device executions a day. Each phone in a run is one execution. Past the limit, runs fail with `TEST_QUOTA_EXCEEDED` until the next day. Check a harness change on a virtual device first (for example `TRIMO_PERF_DEVICES="MediumPhone.arm:34"`), then spend physical runs on the whole suite at once.
- **Virtual devices** are fine for "does the harness work" and for collecting the baseline profile. Their decoder and timing numbers don't count.
- List the phones with `gcloud firebase test android models list --filter=form=PHYSICAL`.

## Read the results

The JSON report, the Perfetto traces and the failure screenshots land in `/sdcard/Android/media/com.vornway.trimo.benchmark/` on the device. `bun scripts/bench/summarize.ts <folder>` turns them into a table. [RESULTS.md](RESULTS.md) explains each file, how to read the numbers and how to check them in a trace.

## Device quirks

The short version; [TROUBLESHOOTING.md](TROUBLESHOOTING.md) has the causes and the full table.

- **MIUI/HyperOS:** no input injection without a SIM-gated setting, a confirmation prompt on every USB install, and accessibility services that can't be switched on from adb. Use the gesture service and an owner at the phone.
- **Phones in another language:** set the app's language to English first.
- **Any phone that uses the gesture service:** one pass per run, started detached, with `--no-restart`.
- **Emulator:** x86_64 APKs, `suppressErrors EMULATOR`, numbers that only show the harness works.
