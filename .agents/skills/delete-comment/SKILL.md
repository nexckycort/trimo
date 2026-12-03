---
name: delete-comment
description: Audit the code comments counted in comments-baseline.json (or in a given path), categorise each as tautology, stale, excuse or decision record, then delete it, file an issue for it, or keep it, and lower the baseline. Use when asked to delete comments, clean up comments, shrink the comments baseline, or run /delete-comment [path].
---

# Delete comments

Code in this repo only keeps comments for a _why_ the code can't express (AGENTS.md, "Comments"). The `flightdeck/no-comments` lint rule enforces it, and `comments-baseline.json` sets how many comments each file may have. This skill removes the ones that don't earn their place and ratchets the baseline down.

## 1. Pick the scope

- With a path argument, work on the baseline entries under that path. Without one, take the whole baseline.
- One PR per project (`apps/mobile`, `apps/server`, `packages/*`). Past ~15 files or ~500 lines, ship it as a GitHub stack (see AGENTS.md, "Stacked PRs").

## 2. List the comments

Run from each project in scope, with the baseline disabled so every comment is reported:

```sh
COMMENTS_BASELINE_OFF=1 bun lint --format=json
```

Keep the `flightdeck(no-comments)` diagnostics. Read each comment with the code around it before judging it: open the file, don't classify from the comment text alone.

## 3. Categorise each comment

| Category            | Test                                                                                                                                                                            | Action                                    |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| **Tautology**       | The name, type, schema or the next line already says it. Section banners, "Helper to…", JSDoc that restates a prop.                                                             | Delete.                                   |
| **Stale**           | Mentions code, files, behaviour or numbers that no longer match (grep for every symbol it names).                                                                              | Delete.                                   |
| **Excuse**          | Justifies a hack: `TODO`, "temporary", fixed sleeps, `setTimeout` timing fixes, copy-pasted workarounds, values duplicated from another package, dead code "kept for parity". | Delete and file an issue to fix the code. |
| **Decision Record** | Records a _why_ the next person would otherwise break: a platform bug, a legacy or backend quirk, a store or security constraint, a value that looks arbitrary but isn't.     | Keep it, rewritten to one line if needed. |

- Be strict with decision records: if a good name, a test or a smaller function would carry the same information, do that and delete the comment. A rule the code and its tests already make obvious is a tautology.
- When a comment mixes two categories, split it: keep the decision, file the hack as an issue.
- The same comment copied into several files is a smell: usually an Excuse (extract the shared code).
- Lint directives (`oxlint-disable-next-line … -- reason`, `@ts-expect-error`) and JSDoc types in `.js` files are not comments for this rule. Leave them.

## 4. Act

- **Delete** only the comment lines. Check the diff: every removed line must be a comment or a blank line (`git diff -U0 | grep '^-' | grep -vE '^-\s*(//|/\*|\*|\{/\*)'`). Then run `bun fmt` in the project.
- **Issue**: one per hack, not per comment. Title in conventional style (`fix(mobile): …`, `refactor(server): …`), body with the file and symbol, what the comment said, why it is a hack and the fix. `gh issue create --title … --body …`.
- **Keep**: leave it next to the code it explains, in English, one line.

## 5. Ratchet the baseline

```sh
bun scripts/lint/comments-baseline.ts
```

It rewrites `comments-baseline.json` from the current code and fails if any file gained comments. Commit the lowered baseline with the deletions; `bun lint` fails while a file sits below its count, so a deleted comment can't come back unreviewed.

## 6. Report

Per category: the count, and for excuses the issue links. Then the lines shed (`git diff --shortstat`) and what is left in the baseline.
