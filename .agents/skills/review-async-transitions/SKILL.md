---
name: review-async-transitions
description: Review Trimo mobile flows with asynchronous state writes, cancellation, retries, or results scoped to an editable source.
---

# Review asynchronous transitions

Trace the initiating event, each await, native callback, timer, terminal outcome, and cleanup. For each completion, identify the operation that owns it and the phase that accepts it. Check close, cancel, retry, and edits to source data between the start and completion. Treat cleanup and progress writes as effects that also need ownership.

Model mutually exclusive phases with tagged states when they carry different data. Recheck phase and attempt identity after awaits and before committing state or starting an effect. Validate the input snapshot when the result depends on an editable clip or range. Keep per-frame updates on shared values.

Use the relevant sibling `verify-*` skill for recorder, export, cutout, voice-over, beats, project sharing, storyboard, or transcript. Pair the model with a real-code regression that resolves the old callback after the newer event. A passing model describes its own bounded transitions. The mobile lint warning covers direct writes from a captured Zustand phase and only serves as a review prompt.
