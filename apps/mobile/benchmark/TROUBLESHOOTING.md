# Benchmark troubleshooting

What went wrong while running the [benchmark suite](README.md) on real phones, CI and Test Lab, why it happened, and what fixes it. Most of it was learned on a Xiaomi 11T Pro (2107113SG, MIUI on Android 14) in December 2026.

## Device quirks

### Input injection (MIUI/HyperOS)

**Symptom.** Imports pass, then every scenario that taps or drags fails with `SecurityException: Injecting input events requires the caller (or the source of the instrumentation, if any) to have the INJECT_EVENTS permission`. `adb shell input keyevent 0` throws too.

**Cause.** MIUI blocks injected input from the shell and from instrumentation unless **USB debugging (Security settings)** is on in Developer options. That switch asks for a Mi account and an inserted SIM. UiAutomator's `click()`, `pressBack()`, `pressHome()` and `UiAutomation.injectInputEvent` all inject.

**Fix.** The suite has an injection-free path:

- Taps call `AccessibilityNodeInfo.ACTION_CLICK` on the labelled node or its nearest clickable parent. React Native pressables handle it like a tap.
- Back and Home are `performGlobalAction(GLOBAL_ACTION_BACK/HOME)`.
- Drags and pinches go through the **Trimo benchmark gestures** accessibility service (`GestureService`, `canPerformGestures`), which builds a `GestureDescription` and calls `dispatchGesture`. A drag that holds still at the end continues the stroke for the hold.
- `UiAutomation` is fetched with `FLAG_DONT_SUPPRESS_ACCESSIBILITY_SERVICES`. Without it, connecting UiAutomation turns other accessibility services off, the gesture service included.

The service only takes over when it is enabled in Settings, so Test Lab and emulators keep injecting as before. It is declared in the benchmark APK's manifest, never in the app's, so the store build can't contain it.

**Owner steps** (the shell can't do them: `settings put secure` fails with `WRITE_SECURE_SETTINGS`):

1. Settings → Additional settings → Accessibility → Downloaded apps → **Trimo benchmark gestures**.
2. Switch it on, wait out MIUI's countdown, tap Allow.
3. Before every run: switch it off, let the host force-stop both packages, switch it on again. See [one pass per run](PHONE.md#one-pass-per-run).
4. Go to the home screen and leave the phone unlocked, plugged in and untouched until the run ends (about 30 minutes).

Check it from the host with `adb shell dumpsys accessibility | grep -E 'Bound services|Crashed services'`: the service must be under Bound, and Crashed must be empty.

### USB installs (MIUI/HyperOS)

**Symptom.** `adb install` fails with `INSTALL_FAILED_USER_RESTRICTED: Install canceled by user`. Gradle's `connectedAndroidTest` fails the same way, because it installs through the same path.

**Cause.** Either **Install via USB** is off in Developer options, or it is on and nobody tapped the confirmation that MIUI shows on the phone for every install. The prompt gives about 10 seconds.

**Fix.** Turn on Install via USB. Before installing, make sure someone is holding the unlocked phone, then install the two APKs one after the other so they can tap Install on each prompt. Always install with `adb install` and run with `am instrument`, never through Gradle. Don't uninstall the old APKs until the owner is ready: if the new install then fails, the phone is left with no app.

### Language

**Symptom.** The app opens but the test times out with "The editor did not open", "Nothing on screen is labelled Edit" or "No text Saved to gallery on screen".

**Cause.** The suite finds controls by their English accessibility labels. A phone set to Spanish shows "Reproducir", "Pausar" and so on. `Editor.kt` knows the Spanish Play and Pause labels, but not the editing tools or the export screen.

**Fix.** `adb shell cmd locale set-app-locales com.vornway.trimo2 --locales en-US` before the run (`get-app-locales` checks it). The suite does this in a `@Before`. Test Lab runs with `locale=en`.

### The gesture service and the test process

**Symptom.** `IllegalStateException: The gesture service is enabled but did not connect`, while `settings get secure enabled_accessibility_services` lists it. `dumpsys accessibility` shows it under **Crashed services**.

**Cause.** A plain `am instrument` force-stops `com.vornway.trimo.benchmark` before the run. The service lives in that process, so it dies. Android records it as crashed and doesn't bind it again on its own, not even when the process comes back.

**Fix.** The owner switches the service off and on. From then on, start runs with `--no-restart` so the tests run in the process the service started.

**Symptom.** Right after a good run, the next `am instrument --no-restart` fails every test within seconds: `Failed to cancel background dexopt job, result: ''`, or `FileNotFoundException: …/temporaryScript_<n>.sh: open failed: ENOENT`.

**Cause.** The benchmark library keeps state from the previous pass in the process (its shell helpers and output paths), so a long-lived process is good for one pass only. Switching the service off and on keeps the same process (`pidof` shows the same PID). Deleting the output folder while that process is alive breaks it too.

**Fix.** Get a fresh process: the owner switches the service off, the host runs `am force-stop` on both packages, the owner switches it on. Then run the whole suite in one pass. To clear old results, delete the folder's contents, not the folder.

### Disconnects during a run

**Symptom.** The run goes well for a while, then every remaining test fails within milliseconds: `RuntimeException: Error while disconnecting UiAutomation… Caused by: DeadObjectException`, then `IllegalStateException: UiAutomation not connected`.

**Cause.** The host-side `adb shell am instrument -w` process was killed by an adb disconnect, a sleeping laptop, or an agent's shell being restarted. The test's UiAutomation connection belongs to that `am` process and dies with it. The tests keep going on the phone with no way to drive the UI.

**Fix.** Start `am instrument` on the device with `nohup … > /data/local/tmp/trimo-bench.log 2>&1 &`, then poll the log and pull the results ([Run the suite detached](PHONE.md#run-the-suite-detached)). A run started this way survives the host going away.

### Build memory

**Symptom.** The machine freezes or processes are killed (`systemd-oomd` in the journal) during a local build. CI's build hangs instead of failing.

**Cause.** The release build compiles the native engine and React Native's C++ for every ABI. On a 30 GB machine with zram swap, Gradle plus the CMake jobs plus a running emulator goes past the swap limit, and `systemd-oomd` kills processes at 90% swap. `/tmp` is RAM-backed too.

**Fix.** Prefer the CI APKs. When you must build locally: no emulator and no other Gradle daemon running, at least 6 GB free, one ABI (`-PreactNativeArchitectures=arm64-v8a` or `x86_64`), a 4 GB heap, two workers, `-Dtrimo.cmakeJobs=2`, `--no-daemon`, and `./gradlew --stop` afterwards. CI uses a 5 GB heap and stops after 70 minutes so a runner out of memory fails instead of hanging.

### Timeline frame numbers

**Symptom.** `timelineFps` is suspiciously flat and low on every phone.

**Cause.** Injecting each `ACTION_MOVE` with `sync = true` makes the test wait for the app to handle it, which caps the drag at the app's input latency.

**Fix.** Already fixed (#120): moves are injected without waiting, and only down and up wait. Keep it that way when you change `Touch.kt`.

**Symptom.** A drag shows one or two frame gaps of 190–470 ms, and other processes (SurfaceFlinger, audioserver) look stuck at the same instant.

**Cause.** The kernel's trace buffer overflowed on the busy CPUs, so the trace has a hole there; the frames were drawn. `traceLostCpus` is above 0 and the trace's `stats` table has `ftrace_cpu_has_data_loss`.

**Fix.** The frame scenarios record with the lean `FRAMES` config and count frames from SurfaceFlinger's events. If `traceLostCpus` is still above 0, raise `buffer_size_kb` in that config and run again; don't report that iteration.

**Symptom.** `scrubSettleMs` never goes under 300 ms.

**Cause.** The old metric took the finger lift, 300 ms after the stop, as the end of the settle.

**Fix.** Already fixed: see how `scrubSettleMs` is measured in the [README](README.md#scenarios).

## Troubleshooting

| Symptom                                                                                             | Cause                                                                           | Fix                                                                                        |
| --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `INSTALL_FAILED_USER_RESTRICTED: Install canceled by user`                                          | MIUI: Install via USB is off, or nobody confirmed the prompt in time            | Turn it on; have the owner tap Install on each prompt                                      |
| `INSTALL_FAILED_UPDATE_INCOMPATIBLE` (signatures don't match)                                       | The installed APK was signed by another machine or CI run                       | Uninstall both packages, then install                                                      |
| `INSTALL_FAILED_NO_MATCHING_ABIS`                                                                   | Arm APKs (from CI) on the x86_64 emulator                                       | Build with `-PreactNativeArchitectures=x86_64`                                             |
| `INJECT_EVENTS` `SecurityException`; `input keyevent` throws                                        | MIUI blocks injection without the SIM-gated security setting                    | Gesture service and accessibility clicks ([Input injection](#input-injection-miuihyperos)) |
| `settings put secure …`: permission denial, `WRITE_SECURE_SETTINGS`                                 | Same MIUI restriction                                                           | The owner switches the service on in Settings                                              |
| "The editor did not open", "Nothing on screen is labelled …"                                        | App not in English                                                              | `cmd locale set-app-locales com.vornway.trimo2 --locales en-US`                            |
| `t01` fails with "The editor did not open" on an English phone                                      | Benchmark APK built without the `.trimo` assets                                 | Run `bun scripts/bench/make-project.ts` before building                                    |
| `t04` and later fail with "The projects list did not show"                                          | The projects come from `t01`/`t02`, which didn't run in this pass               | Run the whole class, or include `t01` and `t02`                                            |
| "The gesture service is enabled but did not connect"                                                | The service crashed when a plain `am instrument` restarted the process          | Owner switches it off and on; use `--no-restart`                                           |
| Every test fails at once: `Failed to cancel background dexopt job, result: ''`                      | Second pass in a process that already ran one                                   | Off, force-stop both packages, on; then one pass                                           |
| `temporaryScript_*.sh: open failed: ENOENT`                                                         | Output folder deleted while the benchmark process was alive, or a stale process | Clear the folder's contents only; get a fresh process                                      |
| Mid-run: `DeadObjectException`, then `UiAutomation not connected`                                   | The host's `am instrument` process died (adb or host disconnect)                | Start it on the device with `nohup`                                                        |
| Cold start passes once, then fails in setup                                                         | `pressHome()` injects a key, which MIUI refuses                                 | Already fixed: Home is a global accessibility action                                       |
| `t13_coldStartCompiled` is skipped                                                                  | It needs `-e trimo.baselineProfile true`                                        | Pass it; `testlab.sh` does                                                                 |
| Macrobenchmark refuses to run on the emulator, or on a low battery                                  | Its config checks                                                               | `-e androidx.benchmark.suppressErrors EMULATOR,LOW-BATTERY`                                |
| `Android snapshot helper output could not be parsed`, or UiAutomation connects but nothing responds | Argent or the e2e suite holds UiAutomation                                      | `adb shell am force-stop com.argent.androiddevtools`; one client at a time                 |
| No `benchmarkData.json`, only traces                                                                | The pass was interrupted; the JSON is written at the end                        | Run again, detached                                                                        |
| `proxyMaxMs` and `proxyCount` are 0                                                                 | No proxy job was traced in that run                                             | Report proxy time as unmeasured, not as 0 ms                                               |
| `gh run download`: `no space left on device`                                                        | `/tmp` is a full RAM-backed tmpfs                                               | `TMPDIR=~/.cache/trimo-perf/tmp gh run download …`                                         |
| CI build fails on HTTP 429 from Maven Central                                                       | Transient rate limit                                                            | Rerun the job                                                                              |
| Test Lab: `TEST_QUOTA_EXCEEDED`                                                                     | The Spark plan's daily physical-device quota is used up                         | Wait for the next day; check harness changes on a virtual device                           |
| Decoder or scrub numbers from the emulator look terrible                                            | The emulator decodes H.264 in software                                          | Use a phone or Test Lab for anything decoder-bound                                         |
| Local build freezes the machine or gets killed                                                      | Out of memory with an emulator or another build running                         | One heavy job at a time, limited heap and ABI, or use CI                                   |
