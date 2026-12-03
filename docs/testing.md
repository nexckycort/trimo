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
- **Project-file versions**: when `PROJECT_VERSION` goes up, freeze a real file of the old version under `packages/core/fixtures/projects/v<n>/` and test that it migrates.
- **`apps/mobile`**: pure logic only (no component rendering), plus `src/dependency-graph.test.ts`, which fails on import cycles.
- **Native engine**: built in CI (`native.yml`); behaviour is checked on devices until it has its own tests.

## Rules

- A test reads as a sentence: `test('deleting closes the gap')`.
- Pure functions get plain input and output assertions. No mocks in `core`.
- Coverage has no threshold. Look at `% Funcs`, not `% Lines`.
