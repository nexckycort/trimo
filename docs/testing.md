# Testing

All tests use [`bun:test`](https://bun.com/docs/test). Each project is tested separately:

```sh
pnpm -r run test          # the whole monorepo
cd packages/core && bun test
bun test -t 'splitClip'   # by name
bun run test:coverage     # with coverage (text + coverage/lcov.info)
```

CI (`.github/workflows/quality.yml`) runs `bun run test:coverage` in each project after the typecheck.

## What gets tested

- **`packages/core`**: every editing operation, the history and project-file decoding. Tests build projects with the helpers in `fixtures.test-support.ts`.
- **Project-file versions**: when `PROJECT_VERSION` goes up, freeze a real file of the old version under `packages/core/fixtures/projects/v<n>/` and add its SHA-256 to `FROZEN` in `project-versions.test.ts`, which checks that every old version migrates and that no shipped fixture changes.
- **`apps/mobile`**: pure logic only (no component rendering), plus `src/dependency-graph.test.ts`, which fails on import cycles.
- **`apps/web`**: pure logic only (no component rendering), plus the [web end-to-end flows](#web-end-to-end-tests). Import cycles are caught by the `import/no-cycle` lint rule.
- **`packages/web-engine`**: pure logic with `bun test`. The compositor's golden frames run in Chromium with `bun run golden` (skipped by `bun test`, since CI has no GPU); see [the web compositor](perf/web-engine-compose.md#golden-frames).
- **Native engine**: built in CI (`native.yml`); its behaviour is covered by the end-to-end suite below.
- **`apps/mobile/e2e`**: end-to-end flows on a real emulator with [e2e](https://e2e.com) and its `@e2e-dev/mobile` engine.
- **`apps/mobile/benchmark`**: the Android Macrobenchmark suite that measures the performance budgets on a release build. It is not a pass/fail test; see [its guide](../apps/mobile/benchmark/README.md) for how to build and run it.

## Media3 patches

`scripts/media3-test/run.sh` runs the Media3 classes the app ships against a fake OpenGL on the JVM. Use it for a bug that a device only shows as a race: it plays the calls in the order that fails, every time. CI runs it when the patches, the vendored modules or the Media3 version change.

## End-to-end tests

The suite drives the release build on an Android emulator: it taps, types and reads the accessibility tree, with no model calls. Every test starts from an app with no data or from a saved project, in English, with three seeded gallery files.

```sh
scripts/android-build.sh assembleRelease -PreactNativeArchitectures=x86_64   # after `expo prebuild`, with no emulator running
adb install -r apps/mobile/android/app/build/outputs/apk/release/app-release.apk
bun run e2e:android                                    # on every booted emulator
E2E_DEVICE=emulator-5560 bun run e2e:android           # on one emulator
cd apps/mobile/e2e && pnpm exec e2e run --target android tests/home.e2e.ts --grep renamed
```

- A failed test keeps a trace with its steps, the screen tree and a screenshot under `apps/mobile/e2e/.e2e/results/`. `junit.xml` and `perf.json` (cold start and project open times, a report rather than a gate) sit next to it.
- CI (`.github/workflows/e2e.yml`) builds the APK and runs the suite on an API 36 emulator for pull requests labelled `e2e` that touch the app or `core`, and on demand. Add the label when a change can break a user flow. Merging or closing the pull request cancels a suite that is still running, so wait for `e2e-ok` before merging when you need the result; to check `main` itself, run `gh workflow run e2e.yml --ref main`.
- The run clears Trimo's data on the emulator it uses. Point `E2E_DEVICE` at a test emulator, not one with projects you want to keep.
- Export frame checks require `ffmpeg` and `ffprobe` on the host. The 4K fixture is generated there; no software codec is bundled in the app. An emulator may fall back to a lower export resolution, so a successful 4K-selection flow does not verify hardware 4K encoding.
- Argent and e2e both drive the emulator through UiAutomation, which takes one client at a time. If e2e fails with `Android snapshot helper output could not be parsed`, run `adb shell am force-stop com.argent.androiddevtools`.
- Leave the emulator's animations on. With the animator scale at 0 Reanimated finishes every `withTiming` at once, so the playhead stops following playback.
- Seeded gallery files are pushed once and reused. If the system photo picker shows them several times after you delete them by hand, reset its index with `adb shell pm clear com.google.android.providers.media.module` and rescan.
- iOS is a target in `e2e.config.ts`, but the seeding and picker helpers are Android-only. Only `tests/gallery-ios.e2e.ts` runs on iOS, by hand on a Mac and not in CI: `E2E_DEVICE=<simulator udid> pnpm exec e2e run --target ios tests/gallery-ios.e2e.ts`. A simulator that has just booted for the first time indexes for several minutes, and taps time out until it settles.

### Effects regression on a phone

`tests/effects-playback.e2e.ts` supports a data-preserving run on an already installed release build in English. It imports a new test project for each case and keeps existing projects, media and settings. Other test files still clear app data. Use the physical device name shown by the runner:

```sh
cd apps/mobile/e2e
TRIMO_E2E_PRESERVE_DATA=1 E2E_DEVICE=2107113SG pnpm exec e2e run --target android tests/effects-playback.e2e.ts
```

The effects flow refuses a physical device unless `TRIMO_E2E_PRESERVE_DATA=1` is set. Its archive contains six distinct media entries, so the decoder changes files between clips instead of optimizing repeated uses of one source.

### Writing one

- Find controls by role and accessible label (`getByRole('button', 'Undo')`) or by `testID` (`getByTestId('tool-text.add')`); every editor tool has `tool-<id>`.
- The timeline and the preview are drawn with Skia and the native engine, so they have no nodes. `pinchTimeline` sends a two-finger gesture straight to the emulator's touch device with `sendevent` as root (the emulator image must be `google_apis`, not a Play Store one), because `adb shell input` has one pointer. `tests/support/timeline.ts` turns timeline seconds into screen points and drags without a fling; assert through what the UI exposes: the `timecode` text, button states, the bounds of the transform handles.
- Importing the seeded videos takes about half a minute, so a flow about editing starts from `openSeededProject(…)` in `tests/support/saved-project.ts`. The first test on a device builds the project through the UI and saves the app's data; the rest restore it in seconds. Use `openSavedFixture(…, 'captions')` for a project from `fixtures/projects/`, and `freshApp` only when the flow is about the first launch, the picker or importing. A new APK or a lost picker permission makes the project be built again.
- Never wait for a fixed time. Wait for the UI with `expect`, and reach a toolbar button that may be off-screen with `openTool`.
- Aim for under a minute per test. CI splits the files into shards by the seconds in `apps/mobile/e2e/timings.json` (`shard.ts`); a file missing from it counts as 60 seconds and still runs. Files that only make sense by hand go in `ON_DEMAND`.
- When only the picture can show a change, compare two `preview` screenshots from the same run with `pixelDifference`. Stored baselines would differ between a desktop GPU and CI's software renderer.
- A flow that needs a project the UI can't build on an emulator (captions need speech recognition) opens one from `fixtures/projects/`: `openFixtureProject` in `tests/support/project.ts` packs it into a `.trimo` archive and imports it through the same intent a shared file uses.
- `tests/wifi-transfer.e2e.ts` uses the host as the PC through `adb forward`; it needs no second device or browser. It pairs with the phone, sends and downloads project files, and checks the fallback page and pairing lock.
- Run a flow on the emulator once, read `screen.tree()` or the failure trace, then write its locators.

## Web end-to-end tests

`apps/web/e2e/*.e2e.ts` drive a production build of the web editor in Google Chrome with Playwright. They are `bun:test` files: each `flow` gets a fresh browser context, so storage and OPFS start empty.

```sh
cd apps/web
bun run e2e                                # build, serve and run every flow
bun run e2e -t 'srt'                       # flows whose name matches
TRIMO_E2E_HEADED=1 bun run e2e -t 'trimo'  # watch it
TRIMO_CHROMIUM_PATH=/opt/google/chrome/chrome bun run e2e   # a Chrome outside Playwright's channel lookup
```

- The run builds `apps/web` with `VITE_E2E=true` into `node_modules/.trimo-e2e/dist` and serves it with the headers in `public/_headers`, the ones production sends, so the page must come up cross-origin isolated. `VITE_E2E` adds `window.trimo` (`src/e2e-handle.ts`): the editor store and a few readers that flows use to assert on the project. Regular builds leave it out. The next run reuses that build when no file outside `apps/web/e2e`, installed package or build variable has changed; delete `node_modules/.trimo-e2e` to force a new one.
- It needs Google Chrome: Playwright's own Chromium has no H.264 decoder. Install it with `pnpm exec playwright install chrome` if `google-chrome` isn't there.
- A failed flow keeps `failure.png` and a Playwright `trace.zip` under `apps/web/e2e/results/<flow>/`. Open the trace with `pnpm exec playwright show-trace <path>`.
- The main browser gets no WebGPU adapter, so the preview engine stays idle and every flow that only edits the project runs anywhere. Flows that need rendered frames (video export, compressing a video) use `gpuFlow`, which runs them in a second browser on the hardware GPU and skips them, with the reason, when there is only Chrome's SwiftShader fallback adapter: its renders never finish. CI runners have no GPU, so those flows run only locally. `TRIMO_E2E_SOFTWARE_GPU=1` runs them on SwiftShader anyway, to check whether that has changed.
- `agent.e2e.ts` starts the workspace MCP server with Bun and speaks MCP over stdio. Its CI flow pairs through the consent dialog, imports media, applies and undoes a batch, replaces the timeline and checks editor state. The export and preview-frame flow uses `gpuFlow` and skips on machines without hardware WebGPU.
- `phone-transfer.e2e.ts` runs a Bun fake phone on a private IPv4 address and exercises pairing, upload, download and resume against the ADR 16 routes.
- The fake phone can drop one upload or download after a configured byte count; the flows assert that the next request resumes at a non-zero offset.
- CI (`.github/workflows/web-e2e.yml`) runs the suite on pull requests that touch `apps/web`, `apps/mcp`, `packages/` or the workflow, and uploads `e2e/results` when it fails. `web-e2e-ok` is the check to require.

### Writing one

- Find controls by role and accessible name, as a user would. Read the project through `window.trimo` instead of the DOM only when the change has no visible text.
- Never wait for a fixed time. Wait for the UI (`locator.waitFor()`, `page.waitForURL`) or poll the project with `until` / `expectProject` from `e2e/support/app.ts`.
- The timeline is a canvas in a worker. Give it focus by clicking it, then drive it with its keys (`S`, `Delete`, arrows); keys reach the worker in order, so they need no waiting in between.

## Rules

- A test reads as a sentence: `test('deleting closes the gap')`.
- Pure functions get plain input and output assertions. No mocks in `core`.
- Coverage has no threshold. Look at `% Funcs`, not `% Lines`.
