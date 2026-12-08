# Architecture and conventions

Trimo is a free, open-source video editor for iOS, Android and desktop Chromium. The one product rule: **fast, native-feeling, zero lag on low- and mid-range phones**. Breaking a budget in [`docs/performance.md`](performance.md) is a bug.

Lint (`bun lint`), format, typecheck, tests and the git hooks enforce most conventions; their messages say what to do. This page holds what they can't check.

## Layout

| Path | What it is |
| --- | --- |
| `packages/core` | Pure TS: project model, editing operations, undo/redo, project-file versions, engine timeline. |
| `packages/theme`, `packages/i18n` | Pure TS: palettes and spacing; `es`/`en` dictionaries. |
| `packages/web-engine`, `packages/web-audio` | The web media engine (WebCodecs/WebGPU) and audio. |
| `apps/mobile` | Expo app: screens, editor store, Skia timeline. Native engine in `modules/trimo-engine` (Swift + AVFoundation, Kotlin + Media3). |
| `apps/web` | Vite + React SPA (TanStack Router, Tailwind, shadcn/ui), Chromium desktop only, cross-origin isolated. |
| `apps/mobile/e2e` | End-to-end flows on an emulator. |
| `docs/adr` | Architecture decisions: read the one covering what you change. |

## Hot path

- Timeline scroll, fling, pinch-zoom and the playhead are shared values on the UI thread; nothing in them may trigger a React render. During playback the playhead is a `withTiming`; native time events only correct drift.
- Video frames never cross into JS: JS sends the engine a declarative timeline (`toEngineTimeline`) plus `play`/`pause`/`seek`.
- Worklet helpers live in the app (`src/editor/timeline/geometry.ts`), not in `core`. No allocation per frame in worklets or native time loops (`useTimelinePaints`).
- Preview and scrubbing play proxies ([ADR 3](adr/0003-proxy-media.md)); export reads originals.
- Judge performance only on a release build on a low-end Android device.

## Editing model

- Times are integer microseconds (`…Us`).
- Editing operations in `core` are pure `(project, …) => project`; returning the same reference means "nothing changed" and the history ignores it. A continuous gesture commits once, when it ends.
- The main track is magnetic: clip positions come from their order.
- Bumping `PROJECT_VERSION` needs a migration in `project-file.ts` and a frozen fixture (the tests check both). A file from a newer version is reported, never dropped; the old file is backed up before migrating.
- Playhead, zoom, selection and open panel live in `<id>.session`, undo steps in `<id>.history`: both disposable.
- Changing the engine timeline shape means bumping `ENGINE_SCHEMA_VERSION` and updating `core`, Swift, Kotlin and the web engine in the same PR.
- Platform codecs only, no FFmpeg ([ADR 1](adr/0001-platform-codecs.md)).

## UI

- Editor tools and panels go through the tool registry and the UI kit: follow [`docs/editor-tools.md`](editor-tools.md). Mobile and web tools mirror each other.
- Colors come from `@trimo/theme`, icons from `expo-symbols` (`SymbolView`) on mobile.

## Testing

`bun run test` in each touched project; tests use `bun:test` next to the code ([`docs/testing.md`](testing.md)). `core` gets a unit test for every editing operation; the apps test only pure logic. Check a device change with the e2e suite (`bun run e2e:android`), not by hand, and add a flow when a fix isn't covered.

## Style the linter can't check

- Follow neighboring files. No comments except a one-line _why_ (raise `comments-baseline.json` in the same PR).
- Keep logic in one function unless it's reused or names a real concept; inline single-use values; avoid unnecessary destructuring (`obj.a`); avoid `try`/`catch`.
- Validate unknown values once at the boundary (Effect `Schema`), then pass typed values inward.
- Main function reads as the happy path; supporting helpers go below it.
- Ask before adding complexity for a speculative race or security edge case.
- Heavy modules that only some paths need are dynamic imports.

## PRs

Conventional titles (`type(scope): summary`, checked in CI). One PR from `main`; only changes over ~500 lines or 15 files ship as a GitHub stack (`gh stack`), each layer passing CI on its own.
