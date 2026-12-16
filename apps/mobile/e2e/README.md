# Trimo Mobile E2E

End-to-end flows that drive the release build of the app on an emulator: they tap, type and read the accessibility tree, with no model calls. Every test starts from a cleared app, in English, with three seeded gallery files. Android is the supported target; iOS is configured, but the seeding and picker helpers are Android-only so far.

## Running

Build and install the release APK, then run the suite from the repo root:

```sh
cd apps/mobile/android && ./gradlew assembleRelease -PreactNativeArchitectures=x86_64   # after `expo prebuild`
adb install -r app/build/outputs/apk/release/app-release.apk
bun run e2e:android                            # on every booted emulator
E2E_DEVICE=emulator-5560 bun run e2e:android   # on one emulator
cd apps/mobile/e2e && pnpm exec e2e run --target android tests/home.e2e.ts --grep renamed
```

The run clears Trimo's data on the emulator it uses, so point `E2E_DEVICE` at a test emulator. A failed test keeps a trace with its steps, the screen tree and a screenshot under `.e2e/results/`, next to `junit.xml` and `perf.json` (cold start and project open times).

## Layout

- `tests/*.e2e.ts`: one file per area (home, editor timeline, preview, layers, zoom, captions, brand, export, settings, resume, regressions, perf).
- `tests/support`: helpers for the app, adb, seeded media, the timeline, pixel comparison and fixture projects.
- `fixtures/media`, `fixtures/projects`: gallery files and projects the UI can't build on an emulator.
- `e2e.config.ts`: targets, timeouts and reporters.

## CI

[`e2e.yml`](../../../.github/workflows/e2e.yml) builds the APK and runs the suite on an API 36 emulator for pull requests labelled `e2e` that touch the app or `core`, and on demand.

Writing a flow and troubleshooting the emulator: [End-to-end tests](../../../docs/testing.md#end-to-end-tests).
