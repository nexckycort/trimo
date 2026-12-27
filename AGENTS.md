# AGENTS.md

Trimo is a free, open-source video editor for iOS and Android. The one product rule: **it must be fast, feel native and have zero lag on low- and mid-range phones**. Every change is judged against the budgets in [`docs/performance.md`](docs/performance.md); breaking one is a bug.

## Architecture

| Path                               | What it is                                                                                                                                                                         |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/core`                    | Pure TypeScript: the project model, editing operations, undo/redo, project-file versioning and the engine timeline. No React, React Native or Expo imports.                        |
| `packages/agent`                   | Pure TypeScript: the agent bridge protocol, schemas, editing operations, declarative timeline compiler and project summary.                                                        |
| `packages/theme`                   | Pure TypeScript: the `light`, `dark` and `media` palettes and spacing, the only place colors are defined.                                                                          |
| `packages/i18n`                    | Pure TypeScript: the `es` and `en` dictionaries and the language list.                                                                                                             |
| `packages/motion-rs`               | Rust: the stabilization motion estimator, shared by the web (wasm, SIMD128) and Android (JNI, NEON). `build.ts` rebuilds its checked-in builds; CI compares them.                  |
| `apps/mobile`                      | The Expo app: screens, editor store, the Skia timeline.                                                                                                                            |
| `apps/mcp`                         | The `trimo-mcp` Node CLI: stdio MCP server, loopback bridge, media upload and export streams.                                                                                      |
| `apps/web`                         | The web editor: a Vite + React SPA with TanStack Router, Tailwind and shadcn/ui, for Chromium desktop only. Served cross-origin isolated (COOP/COEP) so `SharedArrayBuffer` works. |
| `apps/mobile/e2e`                  | End-to-end flows that drive the release build on an emulator.                                                                                                                      |
| `apps/mobile/modules/trimo-engine` | Local Expo module: the native media engine. Swift + AVFoundation on iOS, Kotlin + Media3 on Android.                                                                               |
| `apps/mobile/modules/trimo-transfer` | Local Expo module: Swift + Network.framework on iOS, Kotlin sockets on Android for nearby project transfers.                                                                        |
| `docs/adr`                         | Architecture decisions. Read them before changing what they cover.                                                                                                                 |

### The hot path never touches JavaScript

- The timeline is drawn in one Skia `Picture` recorded in a worklet on the UI thread. Scroll, fling, pinch-zoom and the playhead are shared values; nothing in them may trigger a React render.
- During playback the playhead is a linear `withTiming` on the UI thread; native time events only correct drift.
- Video frames never cross into JS. JS sends the engine a declarative timeline (`toEngineTimeline` in `core`) plus `play`/`pause`/`seek`; the native side owns decoding, composition and rendering.
- A function called from a worklet needs the `'worklet'` directive and lives in the app (`src/editor/timeline/geometry.ts`), not in `core`.
- A worklet captures its closure when it is defined, so a helper it calls must be declared above it (or imported). A `const` helper declared below is `undefined` on the UI thread and crashes the app.
- No allocation per frame in worklets or native time loops: create Skia paints once (`useTimelinePaints`).
- Preview and scrubbing play proxies ([ADR 3](docs/adr/0003-proxy-media.md)); export reads originals.
- Judge performance only on a release build on a low-end Android device.

### Editing model

- Times are integer microseconds everywhere (`…Us`), matching `CMTime` with a 1,000,000 timescale and Media3.
- Editing operations in `core` are pure `(project, …) => project`. Returning the same reference means "nothing changed", and the history ignores it.
- Undo/redo stores immutable snapshots (structural sharing keeps them cheap). A continuous gesture (trim drag, clip drag) commits once, when it ends.
- The main track is magnetic: clip positions come from their order, so there are never gaps.

### Project files

- A saved project carries `version`. Bumping `PROJECT_VERSION` requires a migration in `packages/core/src/project-file.ts` and a frozen fixture of the old version in its tests. Never edit a shipped migration.
- A file from a newer version is reported to the user, never dropped or overwritten. Before migrating, the old file is kept as a backup.
- Where the user was is not part of the project: the playhead, zoom, selection and open panel live in `<id>.session` and the undo steps in `<id>.history`, next to the project file (`src/editor/session/`). Both are disposable: a missing or damaged one opens the project at the start, with an empty history.
- The storyboard plan lives in `<id>.storyboard`, next to the project file. It is user data, not disposable: it is copied when a project is duplicated and deleted with it, and a damaged one is never overwritten until the user confirms a reset.

### Native engine

- Changing the engine timeline shape means bumping `ENGINE_SCHEMA_VERSION` and updating `core`, Swift, Kotlin and the web engine in the same PR.
- Only platform codecs (AVFoundation, MediaCodec via Media3, WebCodecs on the web). No FFmpeg, ffmpeg.wasm or bundled software encoders: see `docs/adr/0001-platform-codecs.md` and `docs/adr/0007-web-engine.md`.

## Mobile views

A mobile view isn't done until it has been reviewed against [`vercel-composition-patterns`](.agents/skills/vercel-composition-patterns/SKILL.md) and [`vercel-react-native-skills`](.agents/skills/vercel-react-native-skills/SKILL.md), and every violation found has been fixed. In the final report, say what the review found and what was fixed.

Colors come only from `@trimo/theme` (`packages/theme`): read them with `useColors()` or `createStyles((colors) => …)` on mobile and through the Tailwind color utilities on the web, never as literals ([ADR 6](docs/adr/0006-themes.md)).

Icons are native symbols from `expo-symbols` (`SymbolView`): SF Symbols on iOS, Material Symbols on Android.

Editor tools and their panels go through the tool registry and use the UI kit in `apps/mobile/src/components/ui/`: follow [`docs/editor-tools.md`](docs/editor-tools.md).

## Testing

Tests use `bun:test` and sit next to the code they test. Read `docs/testing.md` before writing one.

- `packages/core`: unit tests for every editing operation and for project-file decoding.
- `apps/mobile`: unit tests only for pure logic, plus `src/dependency-graph.test.ts`, which fails on import cycles.
- `apps/web`: unit tests only for pure logic.
- Run `bun run test` in the touched project before finishing a change.
- To check a change on a device, run the end-to-end suite (`bun run e2e:android`, or the files that cover it) instead of driving the emulator by hand. Add a flow to `apps/mobile/e2e` when a fix or feature isn't covered yet. See [End-to-end tests](docs/testing.md#end-to-end-tests).

## File size limit

A pre-commit hook (`.githooks/pre-commit`) rejects staged files over 5,000 tokens (bytes / 4, i.e. 20 KB). Keep files small and split by responsibility before they reach the limit. Generated files (lockfiles, codegen, migrations) are exempt via `linguist-generated=true` in `.gitattributes`.

Files in `apps/mobile/src/components/ui/` and `apps/web/src/components/ui/` (the UI kits, one component per file like shadcn/ui) and in `.github/workflows/` are exempt too.

## Worktrees

Create worktrees and large outputs (builds, videos, traces) on disk, for example under `~/.cache/`, never in `/tmp`: on Linux it is often RAM, and a worktree with its dependencies and pnpm store takes several GB. Remove yours with `git worktree remove` when the work is merged.

## Commits and PR titles

Use conventional commit-style messages and PR titles: `type(scope): summary`.

Valid types are `feat`, `fix`, `docs`, `chore`, `refactor` and `test`. Scopes are optional; use the affected package or area when helpful, e.g. `core`, `mobile`, `engine`, `timeline` or `ci`.

Examples: `fix(engine): keep the playhead when the timeline changes`, `feat(core): add clip speed`, `docs: add the codecs ADR`.

## Stacked PRs

Most changes are a single PR branched from `main`; don't stack them. Only a change too large for one PR (about 500 changed lines or 15 files) ships as a [GitHub stack](https://docs.github.com/en/pull-requests/get-started/about-stacked-prs), never as plain branches whose PR bases point at each other. Install the extension once with `gh extension install github/gh-stack`.

```sh
gh stack init feat/speed-core       # bottom layer, based on main
gh stack add feat/speed-mobile       # each new layer on top of the previous one
gh stack submit --auto               # push every layer, open the PRs and the stack
gh stack rebase                      # after changing a lower layer, cascade it up
gh stack sync                        # after a merge, rebase the rest onto main
```

- Every PR in the stack must pass CI on its own: put `core` changes in the same layer as the app code that needs them.
- To turn PRs that already exist into a stack, run `gh stack link <bottom-pr> ... <top-pr>`.
- Merge from the bottom up: merging a PR merges every PR below it, and the ones above are retargeted to `main`.

## Style guide

### General principles

- Follow the existing code style: check neighboring files for patterns before writing new code.
- If a workaround needs a paragraph-long comment to justify it, the code is wrong: fix the code.
- No comments, except a _why_ the code can't express. The `trimo/no-comments` lint rule enforces it. See [Comments](#comments).
- Keep things in one function unless composable or reusable.
- Validate unknown values once at the boundary that owns them. Pass typed values inward instead of repeating `typeof value === "object"` and property-existence checks. Do not defensively revalidate values already guaranteed by a schema, constructor or internal type.
- Do not extract single-use helpers preemptively. Inline the logic at the call site unless the helper is reused, hides a genuinely complex boundary, or has a clear independent name that improves the caller.
- Before adding complexity for a speculative or vanishingly unlikely race or security edge case, explain the concrete failure mode, likelihood and complexity cost to the user and get their buy-in. Do not silently expand scope for theoretical robustness.
- Avoid `try`/`catch` where possible.
- Avoid the `any` type.
- Use Bun APIs in scripts, like `Bun.file()` (the mobile app doesn't run on Bun).
- Rely on type inference when possible; avoid explicit type annotations or interfaces unless necessary for exports or clarity.
- Prefer functional array methods (`flatMap`, `filter`, `map`) over `for` loops; use type guards on `filter` to keep type inference downstream.
- Reduce the total variable count by inlining a value that is only used once.

```ts
// Good
const journal = await Bun.file(path.join(dir, 'journal.json')).json()

// Bad
const journalPath = path.join(dir, 'journal.json')
const journal = await Bun.file(journalPath).json()
```

### Destructuring

Avoid unnecessary destructuring. Use dot notation to preserve context.

```ts
// Good
obj.a
obj.b

// Bad
const { a, b } = obj
```

### Imports

- Never alias imports. Do not use `import { foo as bar } from '...'` or renamed imports like `resolve as pathResolve`.
- Never use type-position `import('...')` references such as `client={posthog as import('posthog-react-native').PostHog}`; add an `import type` at the top instead. Only when two imports genuinely collide on a name and no other option exists, an aliased type import (`import type { Session as AuthSession } from '...'`) is permitted as a last resort — still strongly preferred not to.
- Never use star imports (`import * as Foo from '...'`, `import type * as Foo from '...'`) for our own code or for libraries that export their namespaces by name. Import the namespace by name instead: `import { Effect, Schema } from 'effect'`, then reference `Schema.String`.
- Star imports are allowed only for third-party modules that have no namespace export and are documented that way: Expo SDK modules (`import * as ImagePicker from 'expo-image-picker'`).
- Prefer dynamic imports for heavy modules that are only needed in selected code paths, especially in startup-sensitive entrypoints (app entry, scripts). Destructure dynamic import bindings near the top of the narrowest scope that needs them so they read like normal imports. Avoid inline chains such as `await import('./module').then((mod) => mod.value())` or `(await import('./module')).value()`. Keep branch-specific imports inside the branch that needs them to preserve lazy loading.

### Variables

Prefer `const` over `let`. Use ternaries or early returns instead of reassignment.

```ts
// Good
const foo = condition ? 1 : 2

// Bad
let foo
if (condition) foo = 1
else foo = 2
```

### Control flow

Avoid `else` statements. Prefer early returns.

```ts
// Good
function foo() {
  if (condition) return 1
  return 2
}

// Bad
function foo() {
  if (condition) return 1
  else return 2
}
```

### Complex logic

When a function has several validation branches or supporting details, make the main function read as the happy path and move supporting details into small helpers below it.

```ts
// Good
export const toVehicle = (record: VehicleRecord, today: Date): Vehicle => ({
  ...record,
  status: vehicleStatus(record),
  alerts: vehicleAlerts(record, today),
})

const vehicleStatus = (vehicle: VehicleRecord) => {
  ...
}
```

- Keep helpers close to the code they support, below the main export when that improves readability.
- Do not over-abstract simple expressions into many single-use helpers; extract only when it names a real concept like `vehicleStatus` or `vehicleAlerts`.
- Validate untrusted JSON (project files) with Effect `Schema`, never a bare `JSON.parse` cast.

### Comments

Comments are banned by default: the `trimo/no-comments` lint rule enforces it, and `comments-baseline.json` sets how many each file may have.

- A comment is allowed only for a _why_ the code can't express and the next person would otherwise break: a platform bug, a legacy or upstream quirk, a store or security constraint, a value that looks arbitrary but isn't. Keep it to one line, next to the code it explains.
- Never comment _what_ the code does, and never excuse a hack: fix it, or open an issue.
- Adding a comment means raising that file's count in `comments-baseline.json` in the same PR, so the reviewer approves it explicitly. After removing one, run `bun scripts/lint/comments-baseline.ts`.
- Lint directives with their reason (`// oxlint-disable-next-line rule -- why`) and JSDoc types in `.js` files don't count.
- To audit the comments that remain, use the `delete-comment` skill.

```ts
// Good: a platform workaround nobody would guess from the code
// Above the active slot, or Android drops focus when it's reordered.

// Bad: restates what the code or its structure already shows
/** Feature flags returned by the server. */
// Mock until flags come from a real provider.
// Public: the app reads these before there is a session. (the route is `/public/` and its sibling has `SessionAuth`)
```
