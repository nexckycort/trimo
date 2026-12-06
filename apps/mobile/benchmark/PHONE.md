# Running the benchmark on a USB phone

Step by step for the [benchmark suite](README.md) on a phone plugged into the computer, including Xiaomi phones that refuse injected input. When something fails, see [TROUBLESHOOTING.md](TROUBLESHOOTING.md).

A phone gives real decoder and GPU numbers. Label them with the phone's model. Only the low-end reference devices in `docs/performance.md` answer the budgets.

## Prepare the phone once

1. Turn on Developer options and **USB debugging**.
2. On MIUI/HyperOS, also turn on **Install via USB** (Settings → Additional settings → Developer options).
3. Keep the screen on while plugged in: `adb shell svc power stayon usb`.

## Most phones (input injection allowed)

Install both APKs with `adb install`, set the language, empty the output folder, then start the suite [detached](#run-the-suite-detached) without `--no-restart`. Gradle's `connectedAndroidTest` works on some phones, but `adb install` plus `am instrument` works on all of them and is what this guide uses.

## Xiaomi and other phones that refuse injected input

MIUI refuses every injected input event (`INJECT_EVENTS`) unless **USB debugging (Security settings)** is on, and that switch needs a SIM card and a Mi account. Without it, every tap, drag and key press from the test fails. The workaround needs no injection:

- Taps, Back and Home are accessibility actions (`ACTION_CLICK` on the node, `GLOBAL_ACTION_BACK`/`HOME`).
- Drags and pinches go through **Trimo benchmark gestures**, an accessibility service inside the benchmark APK that calls `dispatchGesture`. It is used only when someone has switched it on in Settings; otherwise the suite injects as before.
- The suite sets the app's language to English before each test.

> This workaround is in commit `65ef494` on the `test/benchmark-without-injection` branch (CI builds it as `bench/no-inject`) and is not on `main` yet. Until it lands, build from that branch for MIUI phones. The store app never contains the service: it lives in the benchmark APK only.

A phone owner has to be at the phone for three things. Ask them in their language, and batch the asks.

1. **Each install.** MIUI shows an "Install via USB" prompt for every `adb install`. The owner has about 10 seconds to tap Install, or the install fails with `INSTALL_FAILED_USER_RESTRICTED`.
2. **Switching the service on.** Settings → Additional settings → Accessibility → Downloaded apps → Trimo benchmark gestures → switch on, wait out the countdown, tap Allow. The shell can't do this: `settings put secure` fails without `WRITE_SECURE_SETTINGS`.
3. **Switching it off and on before each run**, because the suite has to start in a fresh process that hosts the service (see [one pass per run](#one-pass-per-run)).

The full sequence for one run:

```sh
export ANDROID_SERIAL=<serial>
# 1. Owner: switch Trimo benchmark gestures OFF.
adb shell am force-stop com.vornway.trimo.benchmark
adb shell am force-stop com.vornway.trimo
adb shell 'rm -f /sdcard/Android/media/com.vornway.trimo.benchmark/*'
# 2. Owner: switch it back ON, go to the home screen, leave the phone unlocked, plugged in and untouched for 30 minutes.
adb shell dumpsys accessibility | grep -E 'Bound services|Crashed services'   # the service is bound, nothing crashed
adb shell pidof com.vornway.trimo.benchmark                                   # the fresh process the service started
# 3. Start the suite detached, with --no-restart (next section).
```

## One pass per run

Run the whole suite in one instrumentation pass, then stop. Two things force this on a phone that uses the gesture service:

- A plain `am instrument` force-stops the benchmark package first. That kills the gesture service, which runs in the same process. Android marks it as crashed and doesn't bind it again until someone switches it off and on. `--no-restart` avoids the force-stop by running the tests in the process the service already started.
- That process can run only one pass. Macrobenchmark keeps state from the previous pass, so a second `am instrument --no-restart` fails every test at once with `Failed to cancel background dexopt job, result: ''` or a missing `temporaryScript_*.sh`. Switching the service off and on doesn't replace the process; only the off, force-stop, on sequence above does.

On the emulator and on Test Lab there is no service, so a plain `am instrument` can run any subset as often as you like. On Test Lab, one pass still makes the most of the daily quota.

## Run the suite detached

`am instrument -w` keeps the test's UiAutomation connection inside the `am` process. If that process dies because adb disconnects, the host sleeps or the agent's shell is restarted, every remaining test fails with `UiAutomation not connected` or `DeadObjectException`. Start it on the device with `nohup` so it doesn't depend on the host:

```sh
adb shell "nohup am instrument -w --no-restart \
  -e class com.vornway.trimo.benchmark.TrimoBenchmark \
  -e androidx.benchmark.suppressErrors EMULATOR,LOW-BATTERY \
  -e androidx.benchmark.dropShaders.enable false \
  -e trimo.baselineProfile true \
  com.vornway.trimo.benchmark/androidx.test.runner.AndroidJUnitRunner \
  > /data/local/tmp/trimo-bench.log 2>&1 &"
```

Leave out `--no-restart` on phones that don't use the gesture service. Then wait for the end and pull everything:

```sh
until adb shell 'grep -qE "^OK \(|^FAILURES|Tests run:" /data/local/tmp/trimo-bench.log'; do sleep 30; done
out=~/.cache/trimo-perf/$(date +%Y%m%d-%H%M)
mkdir -p "$out"
adb shell cat /data/local/tmp/trimo-bench.log > "$out/instrument.log"
adb pull /sdcard/Android/media/com.vornway.trimo.benchmark "$out/"
bun scripts/bench/summarize.ts "$out" | tee "$out/summary.md"
```

Keep traces under `~/.cache` (or `scripts/bench/results/`, which git ignores), not in `/tmp`. A full run's traces fill a RAM-backed `/tmp` fast.
