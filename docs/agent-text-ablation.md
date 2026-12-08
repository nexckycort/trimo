# Agent text ablation (2026-12-06)

Which agent-facing text earns its context window, measured instead of assumed.

## Setup

- Task: add a "Reset look" clip action (a pure `core` operation and its tests, a tool on mobile and on the web, and en/es strings).
- Score out of 20: 10 hidden probe tests; lint/format/typecheck clean (1); tests pass (1); 8 rubric items graded by a separate model that saw only the anonymous diff.
- 3 fresh `claude -p` sessions (Opus 5.5) per condition. Each ran in a single-commit copy of the repo, so no git history to recover deleted docs from, with no MCP servers and the same prompt.
- Prune rule, fixed before the first run: keep the larger text set only if its median beats the smaller one by at least 2 points.

| Condition | Text | Scores | Median | Median cost |
| --- | --- | --- | --- | --- |
| A | AGENTS.md 13.7 KB, 24 skills, argent rule, all docs | 18, 18, 20 | 18 | $1.59 |
| B | Domain-only AGENTS.md 4.2 KB, docs, no skills | 20, 20, 18 | 20 | $1.20 |
| C | 0.4 KB AGENTS.md, no skills, no editor/testing/performance docs | 19, 20, 20 | 20 | $1.45 |

Results: A < B, and B = C. The full text and the skills were dropped, and AGENTS.md became the minimal C version. The domain notes moved to `docs/architecture.md` for people; agents don't load them up front.

## What the transcripts show

- Skills: one of the 24 vendored skills was opened, once (`vercel-react-native-skills`, run A3). That run cost about twice the median and scored no higher.
- Docs: `docs/editor-tools.md` was opened in every A and B run, and `docs/testing.md` in A. C runs read README/CONTRIBUTING and the neighboring code instead, and still scored 19–20.
- Leaks: run A3 read an icon-list JSON from the main checkout's `node_modules`, not the text under test. The rule said to re-run it, but A's median stays 18 whatever it scores, so it wasn't re-run.
- Recurring failure: 5 of 9 runs lost turns because `apps/mobile` installs `@trimo/core` as an injected copy, so a new `core` file is missing from the mobile typecheck. `typecheck` and `test` in `apps/mobile` now resync it first (`sync-workspace`).
- The only probe failures (P2/P5, three runs in A and B) kept `filterIntensity: 1` instead of removing it. The task text left that open, and all conditions were scored with the same probe.

Limits: one task, a non-device change, a ceiling-heavy score. The argent skills were never exercised by this task; reinstall them with `npx @swmansion/argent@latest init` if device work needs them.
