# Trimo Agent Studio: iterate before exporting

This builds on Trimo Motion Advanced. The MCP server and command-line client inspect and edit a local `.trimo` project headlessly, or pair with the web editor for its WebGPU preview, original-media WebCodecs export and offline audio mixer rather than generating an unrelated approximation of a project. The bridge remains local and consent-based. Times accept integer microseconds or readable expressions such as `2.5s`, `48f@24` or `playhead`; a bare number given to CLI `--at`, `--from` or `--to` is in seconds. In a headless session `playhead` is 0.

## Work on a project file

```sh
trimo inspect video.trimo
trimo --project video.trimo timeline validate
trimo --project video.trimo batch requests.json
```

With MCP, start by calling `open_project_file` with a local `path` to a `.trimo` archive or project JSON. With the CLI, use `--project PATH` for the same workflow. Headless commands read and edit the project model using Trimo's normal migrations and edit operations.

| Workflow                                                                                                 | Project file                         | Paired web editor                                             |
| -------------------------------------------------------------------------------------------------------- | ------------------------------------ | ------------------------------------------------------------- |
| Inspect, apply edits, preview with `dryRun`, set timeline, undo/redo                                     | Yes, with session revisions          | Yes                                                           |
| `get_schema` and time strings                                                                            | Yes                                  | Yes                                                           |
| Validate model and media presence, inspect keyframes and approximate layout                              | Yes                                  | Yes                                                           |
| Create, list, restore and compare checkpoints                                                            | Model snapshots and structural diffs | Model snapshots, structural diffs and optional contact sheets |
| Preview frames, motion, colors, black frames, contact sheets, audio analysis, `analyze_media` and export | `requires_editor`                    | Yes                                                           |
| Import media or stickers, playback, project library and feedback                                         | `requires_editor`                    | Yes                                                           |

Use existing `assetId` references in headless edits. Headless `apply_edits` with `dryRun: true` returns the same preview as the editor and leaves the session's revision, undo history and unsaved state alone. Time strings resolve against the loaded project with the same rules as the editor, except that `playhead` is always 0 because a file has no playback. `get_schema` needs neither a file nor a paired editor. `get_state` with `detail: "full"` includes the underlying project model. One-shot CLI edits save automatically. For MCP and CLI `batch` or `shell`, call `save_project_file` in the same session to persist edits. Undo and redo operate on that session's in-memory history. Pass the current `ifRevision` to guard an edit, and include it when restoring a checkpoint.

Checkpoints use the independent `<path>.checkpoints.json` sidecar. Omit `capture` or set it to `false` for a model-only snapshot. Project saves use a temporary file and atomic replacement. They preserve the archive's embedded media. Trimo rejects newer file versions and keeps a copy of an older file as `<path>.v<old-version>.backup` before saving its migration.

For `requires_editor`, import your saved archive into the web editor. Run the command without `--project` or call MCP `connect`, then approve the pairing.

## Start a paired session locally

```sh
pnpm install --frozen-lockfile
pnpm --filter @trimo/web dev
# in another terminal (repository root)
export TRIMO_EDITOR_URL=http://localhost:5173
bun apps/mcp/src/cli.ts motion --from 0 --to 2 --frames 8
```

Use the actual Vite URL if its port differs. Pair with the updated editor, not an older deployed version. Approve the pairing in the editor. Open/import a project first. To install the bundled CLI, run `cd apps/mcp && bun run build && npm link`, or build the existing standalone binary with `bun run build:binary --outfile=dist/bin/trimo`. The npm package also provides the `trimo` alias. Single commands pair independently; use `trimo shell` or `trimo batch requests.json` to retain one pairing and avoid opening the browser on every call. Shell input is newline-delimited JSON `{ "name": "tool_name", "input": {} }`; stdout is JSON, progress and pairing URL go to stderr. `--image-dir` changes where one-shot commands save their images. `imageDir` is available on batch requests.

```sh
trimo project inspect
trimo frame --at 1.5 --width 480
trimo motion --from 4 --to 6 --frames 8
trimo audio peaks --from 0 --to 30
trimo timeline validate
trimo feedback list
trimo preview --from 4 --to 6 --output draft.mp4
trimo render-range --from 4 --to 6 --output segment.mp4 --fps 30 --resolution 1080
trimo checkpoint save --json '{"name":"v1"}'
trimo diff --before v1 --after v2
```

Batch example (the project must be open with at least 6 seconds of media):

```json
[
  { "name": "get_state", "input": { "detail": "full" } },
  { "name": "save_checkpoint", "input": { "name": "v1" } },
  {
    "name": "inspect_motion",
    "input": { "startUs": 4000000, "endUs": 6000000, "frames": 8 }
  },
  {
    "name": "inspect_audio",
    "input": { "startUs": 4000000, "endUs": 6000000 }
  },
  { "name": "get_feedback", "input": {} },
  { "name": "validate_project", "input": {} }
]
```

## Plan a batch

Call `get_schema` or run `trimo schema` to discover edit operation parameters and the filter, adjustment, effect, transition, text template and caption style IDs. Pass `{"op":"split_clip"}` or run `trimo schema split_clip` for a single operation. The catalog is available before pairing and in headless sessions.

Send `apply_edits` with `dryRun: true` to validate a batch. The response lists the affected items in `changes` and a `commit` object to resend to apply exactly that proposal. A dry run leaves the project and undo history untouched.

## Tools

| Tool                                               | Result / behavior                                                                                                                                                                                                                         |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `inspect_motion`                                   | Real contact sheet, sampled RGB frame-to-frame differences, timestamps, and keyframe trajectory samples.                                                                                                                                  |
| `contact_sheet`                                    | JPEG contact sheet with timestamps; images are MCP image content, not base64 JSON text.                                                                                                                                                   |
| `inspect_colors`                                   | Quantized dominant colors, luminance and frame-difference measurements.                                                                                                                                                                   |
| `detect_black_frames`                              | Samples where at least 98% of pixels fall below luminance `threshold` (default 0.05).                                                                                                                                                     |
| `inspect_keyframes`                                | Relevant layers and sampled interpolated transform values; optional layerId.                                                                                                                                                              |
| `inspect_layout`                                   | Approximate text/overlay bounds, suspected overlap and outside-canvas warnings. Does not infer exact glyph metrics or alpha masks.                                                                                                        |
| `validate_project`                                 | Checks timeline, source references and ranges, invalid keyframes, missing media/mattes and layout warnings.                                                                                                                               |
| `inspect_audio`                                    | Actual mixed audio with timeline effects from the existing mixer (peak/RMS, near-full-scale fraction, silence bins, sampled frequency magnitudes and onset estimates).                                                                    |
| `detect_beats`                                     | Estimated onsets of the mixed timeline; not guaranteed beat-grid BPM.                                                                                                                                                                     |
| `compare_revisions`                                | ID-based structural diff between two checkpoints saved with `save_checkpoint`.                                                                                                                                                            |
| `get_feedback`, `add_feedback`, `resolve_feedback` | Persistent comments, timestamps, optional layer/normalized region and revision.                                                                                                                                                           |
| `preview_range`, `render_range`                    | Actual partial export: MP4, GIF or audio (M4A or WAV) with the [export format options](#export-formats); preview defaults to 480p, smaller quality, no stabilization wait. Frame rates and resolutions are validated like `export_video`. |

Sampling tools accept `startUs`, `endUs`, optional `frames` (2–24), `maxSize` (64–480). The end is exclusive. Sampling pauses playback, temporarily seeks, then restores the playhead; it does not resume playback automatically. Requires visible web editor, no active crop/draft, loaded media and an attached GPU. The cache is a 16 MiB LRU of encoded preview samples; keys include time, resolution, global canvas/background and active segments/overlays/texts/filters. It invalidates conservatively when the source store, stabilization state, canvas identity/size or project changes. This does not cache final encoded video chunks. Audio is read in blocks, limited to 120 s per call; the existing mixer applies its limiter, so near-full-scale statistics do not prove pre-limiter clipping. Diagnostics are sampled, not exhaustive. Overlap can be intentional.

Range export changes the worker's frame loop, reader sampling, audio read offset and output timestamps. The scene is evaluated on the original clock and encoded on a zero-based output clock. It does not create a full render and then trim it. Original assets are still required and the encoder still initializes per job. Frame-level edits outside the interval may affect it through transitions or magnetic clip layout; source timestamps and dependencies account for those effects.

## Export formats

`export_video`, `render_range` and `preview_range` share these options, on top of `resolution`, `fps`, `codec` and `quality`. They are described in [Export formats](export-formats.md).

- `format`: `video` (default), `gif`, `audio` or `fcpxml`. `audioOnly: true` still selects audio. `fcpxml` exports the whole timeline and rejects a range.
- `audioContainer`: `m4a` (default) or `wav`, for `format: "audio"`.
- `loudness`: `off` (default), `streaming` (−14 LUFS), `podcast` (−16) or `broadcast` (−23). The gain is applied to the mix before encoding and keeps true peaks under −1 dBTP.
- `maxSizeMb`: 0.25 to 4096. Lowers the video bitrate to fit. A limit that is too small for the clip still exports at the minimum bitrate and reports `met: false`.
- `subtitles`: `srt`, `vtt` or `both`. Writes the caption files next to `outputPath` with the same name. Fails with `invalid` when the project has no captions, and with `file_exists` before rendering when a sidecar exists and `overwrite` is not set.
- `gifWidth` (64–1280) and `gifFps` (1–25), for `format: "gif"`. Silent and looping, with one 255-color palette. A GIF over the 64-million pixel-frame cap is rejected before encoding.

The result reports what was written: `path`, `bytes`, `container`, `durationSeconds`, `resolution`, `loudness` (`integratedLufs`, `truePeakDbtp`, `gainDb`), `maxSize` (`megabytes`, `met`), `settings`, `subtitles` (the sidecar paths) and, for MP4 and M4A, the container `report`. The editor measures the output file itself, not the plan. The tool adds a `note` when the extension of `outputPath` does not match the container. `integratedLufs` is `null` when the mix has no audible block.

## Rough cut

Two edits make a first cut from analysis. Both are `apply_edits` operations, with a granular tool of the same name, and each applies as one undo step.

`remove_silences` cuts silent source ranges out of clips and closes the gaps, so the main track stays magnetic:

```json
{
  "op": "remove_silences",
  "assetId": "a",
  "silences": [{ "startUs": 1000000, "endUs": 3000000 }],
  "paddingUs": 100000,
  "clipIds": ["clip-1"]
}
```

- `silences` are source-relative ranges: pass the `silence` ranges `analyze_media` returns (`kinds: ["silences"]`, `wholeAsset: true`; tune `silenceThresholdDbfs` and `minSilenceUs` there).
- `paddingUs` (default 100,000) is kept on each side of the speech around a gap. Gaps are not padded where they touch the edge of a clip. Ranges shorter than 50 ms after padding are ignored, and so is a piece of clip left shorter than 100 ms.
- `clipIds` limits the cut to those main-track clips. Omit it to cut every clip of `assetId`. Speed and reversed clips map the source range onto the timeline.
- Each gap splits the clip. The first piece keeps the clip ID and its fade-in and entrance animation. The last piece keeps its fade-out, exit animation and transition. New piece IDs appear in `created`.
- Captions, texts, filter segments, markers, overlays and audio clips after a gap move earlier by the time removed, so captions stay in sync. A caption or filter that spans a gap shrinks by it, and one entirely inside a gap is deleted. Overlays and audio clips keep their length and only move their start. Markers inside a gap are dropped.
- Unknown `clipIds` or `assetId` are rejected with `not_found`. A clip made only of silence is left alone.

`snap_cuts_to_beat` moves each main-track cut onto the nearest timeline marker, such as the beats saved with `set_markers`:

```json
{ "op": "snap_cuts_to_beat", "toleranceUs": 200000 }
```

- A cut moves when a marker lies within `toleranceUs` (default 200,000) and both neighboring clips have enough source to roll into. The previous clip's end and the next clip's start move together, so no later clip, caption or overlay shifts and the project length is unchanged.
- Cuts that carry a transition are left as they are, and a marker snaps at most one cut. The operation is unchanged when nothing moves.

The web and mobile editors offer both as Silences and Snap cuts in the clip tools. Silences listens to the clip's source once, then previews the count and time removed ("Removes 7 silences, 12.4 s") as the threshold, minimum length and padding change.

## Review from the editor

Click **Feedback / Comentarios** above the preview. Pause, choose a layer if desired, use the current time, optionally drag a rectangle over the image, type the comment and save. Click timestamps to seek to a note. Resolve/reopen comments or copy the unresolved JSON to a coding agent. Feedback persists in `projects/<id>.review` in OPFS, independent of the `.json` project schema. Project deletion removes the review sidecar together with the project's checkpoints. Reviews are local to the web origin/browser, not included in the portable project archive or synchronized to mobile. Limits: 1,000 comments, 24 MiB sidecar. Checkpoints are the editor's own (`save_checkpoint`, `list_checkpoints`, `restore_checkpoint`, `delete_checkpoint`); see the [MCP README](../apps/mcp/README.md).

## Trust and review

Access grants and **Copy agent context** are the editor's own; see the [MCP README](../apps/mcp/README.md).

- **Touched items.** After an agent batch commits, the timeline outlines the clips, texts and overlays it changed with the keyframe color. The outline stays until the user's next edit. `apply_edits` returns the ids as `touchedIds`.
- **Revert one agent edit.** The agent edits menu (history icon in the editor header) lists the recent batches with a label and time. Reverting the latest history step undoes it. Reverting an older batch restores its snapshot only when no later step changed the same items; otherwise the entry is disabled and says why. Ctrl+Z still undoes a whole batch.

## Use FFrames where appropriate

Install the upstream skill: `npx skills add https://github.com/dmtrkovalenko/fframes --skill fframes-video`. Develop and compile a trusted FFrames Rust project using its own native preview and CLI; Trimo adds a local wrapper that passes arguments through without a shell. Example:

```sh
trimo fframes /absolute/path/to/compiled-video preview
trimo fframes /absolute/path/to/compiled-video strip -n 8
trimo fframes /absolute/path/to/compiled-video inspect
trimo fframes /absolute/path/to/compiled-video render --draft -o draft.mp4
```

Consult the [upstream CLI](https://github.com/dmtrkovalenko/fframes/blob/main/AGENTS.md) for the version you use. After iterating, render the final animation and use `import_fframes_render` to insert it. This is suitable for FFrames 3D, Lottie and shader scenes, which remain external code, not editable native geometry inside Trimo. The wrapper is CLI-only and must only execute a binary that you trust; it is not a remote code-execution MCP tool. FFrames/Rust are optional for Trimo's web inspection workflow.

## Checks and known boundaries

- `bun scripts/iteration-smoke.mjs`: pure sample boundaries, luminance/palette, LRU, and range timing checks.
- `bun test` in `apps/web`, `apps/mcp`, `packages/web-engine`: unit and registry tests.
- `bun run e2e` in `apps/web`: extended agent GPU flow covers sheets, cache hits, checkpoint comparison and restore, persistent feedback and partial output duration.
- Native Android/iOS direct Rust graphics integration, native dynamic audio inspection, mobile review UI, editable Lottie/3D/shader layers, exact layout diagnostics, portable review archives and final-encode incremental cache remain follow-up work. External FFrames already supports its own native preview. No new promises about realtime complexity or performance without benchmarking.
