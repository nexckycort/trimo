---
name: verify-transcript
description: Check the mobile transcript state machine with TLC when changing its transitions or asynchronous callbacks.
---

# Verify Transcripción

Cancellation invalidates the transcript result even if speech recognition completes later.

Review `apps/mobile/src/editor/transcript/transcript-store.ts` (cancelTranscript / resetTranscript). Baseline is `81bdab93` plus the working tree changes present during modeling. Reconnect each action to the current code before advancing the baseline.

Run from this skill directory with Java 11 or later and the TLA+ tools jar from release v1.7.4:

```sh
java -cp "$TLA2TOOLS_JAR" tlc2.TLC -metadir "$(mktemp -d)" -config Flow.cfg Flow.tla
java -cp "$TLA2TOOLS_JAR" tlc2.TLC -metadir "$(mktemp -d)" -config Broken.cfg Flow.tla
```

The first run checks the intended guard. The second must report a shortest counterexample via `StaleCompletion` from `CancelledWhileWorking` to `Ready`. The mutant represents accepting the forbidden event and is a check on the model, not injection into app code. Use pstack `/statechart` with `view.mjs` to inspect both runs.

This finite model covers one flow and at most one named retry. It abstracts native completion to events and excludes timing, progress, payloads, and unrelated UI state. `Wait` permits stuttering. A pass checks the model only. When code changes, trace every affected callback, update corresponding actions and replay any counterexample in the real code before calling it a product bug.
