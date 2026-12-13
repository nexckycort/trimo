---
name: trimo-editing
description: Edit video in the Trimo web editor through Trimo MCP. Use for inspecting source footage, planning timeline changes, applying edits with revision checks, reviewing social framing, and exporting a verified render.
---

# Edit with Trimo

1. Call `connect` for a paired editor. Ask the user to approve pairing if pending. Reading is available after consent. Editing and exporting require the corresponding grants in the editor.
2. Inspect `get_state` and `get_capabilities`. Use the current project and revision, and use a pasted editor context to identify the intended selection or playhead. Inspect again if the pasted revision differs. Use asset and clip IDs from that project.
3. Call `analyze_media` on relevant source ranges. Compare the returned range with the asset duration. RMS and sample peak are dBFS measurements. Integrated loudness for mono and stereo is in LUFS. Beats and shot changes are candidates. For speech, request `transcribe: true`. If the model is required, ask the user to install it in the Captions panel, or explain how you proceeded without speech data.
4. Inspect the source with `preview_frame` and `assetId`. Use `timesUs` for chosen source times or `count` for an evenly sampled sheet. Use `preview_frame` without `assetId` for a timeline frame. On vertical projects, use `socialLayout` to inspect title overlaps with the selected platform's Trimo overlay.
5. Propose a batch with `apply_edits` or `set_timeline`, `dryRun: true`, and the inspected `ifRevision`. Check the proposed duration, clips, text, and unchanged edits. Use explicit IDs where later edits need them. IDs generated in a dry run are provisional.
6. Save a named checkpoint for substantial edits when a durable recovery point helps. A project keeps up to 20; `delete_checkpoint` frees a name or a slot. Commit the verified proposal by calling the same tool with the dry run's `commit` object as its arguments: it holds the resolved times, so `playhead` or `cut:1` can't move, and the inspected revision. If the editor reports `stale_state`, inspect again and update the proposal to account for the new state.
7. Verify through `get_state` and timeline previews at cuts and titles. If you need to reverse your edit, check the latest revision so `undo` applies to your step. A checkpoint restore is also one undoable edit.
8. When export is requested, call `export_video` with the intended output path and settings. If it reports `unsupported_export`, the resolution, frame rate or audio-only request can't be honored as asked: follow its hint instead of retrying. Confirm the delivered path and actual duration, track codecs, and dimensions from its report. Call out unavailable measurements as unavailable. If a tool reports `unsupported_by_editor`, ask the user to reload the editor tab instead of dropping the option.

Time inputs accept integer microseconds, seconds strings such as `2.5s`, durations such as `1m30s`, clock time such as `00:01:30.500`, and frames such as `48f@24`. Timeline references include `playhead`, `end-1s`, `cut:1`, and `beat:1`; cuts and beat markers are one-based. Use explicit source times for contact sheets and analysis.
