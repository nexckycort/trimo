# Trimo Mobile

The Android and iOS editor app: Expo, React Native, Expo Router, Reanimated and Skia. It runs only in a development build (`expo run:*`), not in Expo Go, because the native engine in `modules/trimo-engine` is a local Expo module.

## Development

Run `scripts/setup.sh` from the repo root first. You need the Android SDK for Android and Xcode for iOS.

```sh
pnpm --filter @trimo/mobile exec expo install --fix
pnpm --filter @trimo/mobile android
pnpm --filter @trimo/mobile ios
pnpm --filter @trimo/mobile start   # Metro only, for an installed development build
```

### Nexo

Feature flags, error reports and in-app feedback go through [Nexo](https://www.npmjs.com/package/@nexckycort/nexo) (`src/lib/nexo.ts`). Copy `.env.example` to `.env` and fill in:

- `EXPO_PUBLIC_NEXO_URL`: the Nexo API.
- `EXPO_PUBLIC_NEXO_KEY`: a public key (`pk_…`). Never a secret `sk_…` key: `EXPO_PUBLIC_` values ship inside the app.

Without them Nexo stays off: no network, the flags keep their defaults (`src/lib/flag-defaults.ts`) and Settings hides Help and feedback. EAS builds and updates read them from the `production` environment (`eas env:create`).

Native crashes are saved on the device and reported the next time the app opens (`reportNativeCrash`), with paths, URIs and quoted text removed from the message (`src/lib/crash-privacy.ts`). With error reports off they are deleted without being sent. They need a store build that carries the native side; an OTA cannot add it.

Judge performance only on a release build on a low-end Android phone, never on a debug build or a simulator. The budgets are in [`docs/performance.md`](../../docs/performance.md).

## Layout

- `src/app`: routes (Expo Router): the projects, brand and settings tabs, the editor, import, record and compress.
- `src/editor`: the editor screen, its store, the Skia timeline and one folder per tool (`text`, `audio`, `overlay`, `captions`…).
- `src/editor/tools`: the tool registry. Tools and their panels follow [`docs/editor-tools.md`](../../docs/editor-tools.md).
- `src/components/ui`: the UI kit, one component per file.
- `src/lib`: project storage, save queue, media import and cleanup.
- `src/export`, `src/compress`, `src/recorder`, `src/project-io`: export, compression, the camera recorder and `.trimo` import/export.
- `modules/trimo-engine`: the native media engine. Swift + AVFoundation in `ios/`, Kotlin + Media3 in `android/` (with an in-house Media3 patch in `android/media3-patch`). JavaScript sends it the engine timeline plus play, pause and seek; frames never cross into JS.
- `benchmark`: the Android Macrobenchmark suite that measures the budgets ([its guide](benchmark/README.md)).

## Rules

- The timeline is one Skia `Picture` recorded in a worklet on the UI thread. Scroll, zoom and the playhead are shared values and never trigger a React render.
- Colors come only from `@trimo/theme` through `useColors()` or `createStyles` ([ADR 6](../../docs/adr/0006-themes.md)). Strings come from `@trimo/i18n`.
- Icons are native symbols from `expo-symbols`.
- Changing the engine timeline shape means bumping `ENGINE_SCHEMA_VERSION` in `core` and updating Swift, Kotlin and the web engine in the same PR ([ADR 2](../../docs/adr/0002-engine-boundary.md)).
- Only platform codecs ([ADR 1](../../docs/adr/0001-platform-codecs.md)). Preview plays proxies, export reads originals ([ADR 3](../../docs/adr/0003-proxy-media.md)).

See [AGENTS.md](../../AGENTS.md) for the full list.

## Checks

```sh
pnpm --filter @trimo/mobile typecheck
pnpm --filter @trimo/mobile test        # pure logic and the import-cycle check
pnpm --filter @trimo/mobile doctor      # React Doctor
```

User flows are covered by the end-to-end suite in [`e2e`](e2e/README.md).

## Releases

Every merge to `main` that touches the app ships an OTA update or a store build: see [`docs/releases.md`](../../docs/releases.md).

### Store update notice

Ship a native build with this feature first. Earlier binaries lack the notice and the native version reader. An OTA alone cannot add the native module.

1. In the mobile Nexo environment, keep the boolean `store-update` off while preparing a release.
2. Set the string flags below for each store. Use plain text for notes. Leave the version empty for a store where the release is unavailable.

| Android                        | iOS                        | Example value                               |
| ------------------------------ | -------------------------- | ------------------------------------------- |
| `store-update-android-version` | `store-update-ios-version` | `1.29.0`                                    |
| `store-update-android-en`      | `store-update-ios-en`      | Fixed export crashes.                       |
| `store-update-android-es`      | `store-update-ios-es`      | Corregimos cierres inesperados al exportar. |

3. Verify the release is available to the intended audience in each configured store before enabling `store-update`. Turn it off to withdraw the notice. Offline clients can retain cached values until Nexo refreshes.

Only older binaries see the notice on the Videos tab. Missing notes in the selected language or invalid versions suppress it. Use three numeric version components. Both actions and Back silence that version for the session and for seven days across launches. A newer target can appear immediately.

For the Android release test, use an English test emulator and a build connected to a dedicated Nexo test environment. Use the example notes with target `99.0.0`, enable the test switch and run `TRIMO_STORE_UPDATE=1 bun run e2e:android tests/store-update.e2e.ts` from the repository root.
