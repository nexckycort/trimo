# @trimo/core

The editing model shared by the mobile app and the web editor. Pure TypeScript: no React, React Native, Expo or browser imports.

## What's in it

- `project.ts`: the `Project` type, `createProject` and `PROJECT_VERSION`.
- `timeline.ts`, `clip-timing.ts`, `overlays.ts`, `text.ts`, `audio.ts`, `captions.ts`, `filters.ts`, `transitions.ts`, `keyframes.ts`, `look.ts`, `cutout.ts`, `brand-kit.ts`…: editing operations, one file per area, each with its test.
- `history.ts`: undo/redo over immutable snapshots.
- `project-file.ts`: decoding project files with Effect `Schema` and migrating old versions.
- `project-archive.ts`: the `.trimo` archive (manifest, project and media) that moves a project between devices.
- `engine.ts`: `toEngineTimeline`, the declarative timeline the native and web engines play, and `ENGINE_SCHEMA_VERSION`.
- `export.ts`, `compress.ts`: export presets (720p, 1080p, 4K) and compression settings.

Everything is exported from `src/index.ts`.

## Rules

- Times are integer microseconds everywhere (`…Us`), matching `CMTime` with a 1,000,000 timescale and Media3.
- Editing operations are pure `(project, …) => project`. Returning the same reference means nothing changed, and the history ignores it.
- The main track is magnetic: clip positions come from their order, so there are never gaps.
- Bumping `PROJECT_VERSION` requires a migration in `project-file.ts` and a frozen fixture of the old version in `fixtures/projects/`. Never edit a shipped migration.
- Changing the engine timeline shape means bumping `ENGINE_SCHEMA_VERSION` and updating Swift, Kotlin and the web engine in the same PR ([ADR 2](../../docs/adr/0002-engine-boundary.md)).
- Functions called from a worklet live in the app, not here.

## Checks

```sh
cd packages/core
bun run typecheck
bun run test
```

Every editing operation and project-file decoding has unit tests, with no mocks. See [`docs/testing.md`](../../docs/testing.md).
