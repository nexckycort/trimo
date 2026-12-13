# trimo-mcp

`trimo-mcp` is a local [Model Context Protocol](https://modelcontextprotocol.io/) server and CLI for Trimo projects. It edits local project files headlessly and pairs with the Trimo web editor over a loopback WebSocket for rendering and media operations.

## Requirements

- Desktop Chrome or Edge for paired editor commands. Keep the tab visible when capturing the composed timeline with `preview_frame`. Contact sheets use the source file directly.
- A local MCP client that supports stdio, such as Claude Code or Codex, when using the MCP server.
- Linux (glibc) or macOS on x64 or arm64, or Windows on x64. The Linux and macOS installer uses Bash, curl, standard shell utilities and either `sha256sum` or `shasum`.

## Install

Automatic MCP registration is available in [Trimo MCP 0.2.0 or later](https://github.com/nexckycort/trimo/releases). Build the CLI and editor from this checkout to try the expanded workflows before they ship in a release. On Linux and macOS, run the installer to get the latest binary.

```sh
curl -fsSL https://raw.githubusercontent.com/nexckycort/trimo/main/apps/mcp/install.sh | bash
```

The script verifies the SHA-256 checksum and installs `~/.local/bin/trimo-mcp` without sudo. It creates a `trimo` symlink in the same directory if the name is available. Add `~/.local/bin` to your `PATH` to run `trimo`, or use `~/.local/bin/trimo-mcp` directly. The binary includes its runtime. To install a specific release, pass its version to Bash:

```sh
curl -fsSL https://raw.githubusercontent.com/nexckycort/trimo/main/apps/mcp/install.sh | TRIMO_MCP_VERSION=1.2.3 bash
```

On Windows, download `trimo-mcp-windows-x64.exe` and `checksums.txt` from the release assets. Compare `Get-FileHash .\trimo-mcp-windows-x64.exe -Algorithm SHA256` with the matching entry, then save the verified executable as `trimo.exe` or `trimo-mcp.exe`.

## Connect your MCP client

With the `codex` or `claude` CLI on your `PATH`, run the matching command.

```sh
trimo mcp install codex
trimo mcp install claude
```

On Windows, run the downloaded executable directly in PowerShell, for example `.\trimo.exe mcp install codex`. Automatic registration requires a client executable that Trimo can launch directly, such as `codex.exe` or `claude.exe`.

Trimo calls your client's CLI to register the absolute path to its stdio server in your user settings. Restart the client and ask it to use `open_project_file` for a local file or `connect` to pair. For pairing, review the permission request and choose **Connect** in the editor. The connection starts with read access. Enable **Allow edits** or **Allow exports** for the operations you want the agent to perform. You can revoke either grant from the connection panel or choose **Disconnect** to revoke the session.

For manual registration, including when you use the npm package, configure a local stdio server with the absolute path to `trimo-mcp` and no arguments. In clients with JSON configuration, replace the path in this example with yours.

```json
{
  "mcpServers": {
    "trimo": {
      "command": "/absolute/path/to/trimo-mcp"
    }
  }
}
```

## Tools

The server exposes 80 tools.

- Project and session: `connect`, `get_state`, `get_capabilities`, `get_schema`, `list_projects`, `create_project`, `open_project`, `wait_until_ready`, `open_project_file`, `save_project_file`.
- Editing and timeline: `apply_edits`, `set_timeline`, `add_clip`, `move_clip`, `trim_clip`, `split_clip`, `update_clip`, `duplicate_clip`, `delete_item`, `set_clip_look`, `set_clip_framing`.
- Media: `import_media`, `analyze_media`.
- Checkpoints: `save_checkpoint`, `list_checkpoints`, `restore_checkpoint`, `delete_checkpoint`.
- Additional edits: `set_clip_animation`, `set_transition`, `set_stabilization`, `clip_to_overlay`, `extract_audio`, `replace_media`, `add_text`, `update_text`, `style_text_range`, `duplicate_text`, `set_captions`, `add_filter_segment`, `update_filter_segment`, `set_keyframe`, `remove_keyframe`, `add_audio`, `update_audio`, `split_audio`, `set_track_muted`, `add_overlay`, `update_overlay`, `set_canvas`, `set_markers`, `remove_silences`, `snap_cuts_to_beat`.
- Playback and history: `seek`, `play`, `pause`, `undo`, `redo`.
- Motion graphics: `add_motion_graphic`, `add_vector_scene`, `add_audio_visualizer`, `import_fframes_render` (see [motion guide](../../docs/motion-graphics.md)).
- Iteration: `inspect_motion`, `contact_sheet`, `inspect_colors`, `detect_black_frames`, `inspect_keyframes`, `inspect_layout`, `validate_project`, `inspect_audio`, `detect_beats`, `compare_revisions`, `get_feedback`, `add_feedback`, `resolve_feedback`, `preview_range`, `render_range`. See [Agent Studio](../../docs/agent-studio.md).
- Output and clip jobs: `export_video`, `preview_frame`, `reverse_clip`, `freeze_frame`. `export_video` and `render_range` write MP4, GIF, M4A, WAV or FCPXML. They accept `format`, `audioContainer`, `loudness` (`streaming`, `podcast`, `broadcast`), `maxSizeMb`, `subtitles` (`srt`, `vtt`, `both`), `gifWidth` and `gifFps`, and report the size, duration, resolution and measured loudness of the file, plus the MP4/M4A `report`. [Export formats](../../docs/export-formats.md).

Audio cleanup is part of the same edits. `update_clip` and `update_audio` (and the `clips` and `audio` of `set_timeline`) accept `noiseReduction` (0 to 1) and `enhanceVoice`. `update_audio` and `add_audio` also accept `voice` (the clip counts as speech) and `duck` (`{ "amountDb": 12, "attackUs": 200000, "releaseUs": 600000 }`, every field optional, `null` turns it off), which lowers the music under every voice. The editor measures the voices once and keeps them in the project; the web and mobile editors do that on their own when a clip is ducked. [Audio cleanup](../../docs/audio-cleanup.md).

## Review an agent edit

- Use **Copy agent context** in the editor header to share the project ID, revision, selection and current playhead. Ask the agent to fetch `get_state` before applying edits.
- `apply_edits` and `set_timeline` accept `dryRun: true` and `ifRevision`. The proposal uses the normal editor validation. Local paths are staged, probed and removed before the dry run returns. The project, revision and undo history stay as they were. Generated IDs are provisional. The result's `changes` object lists the added, removed, changed and reordered items per group, the main-track clips whose position shifts, and the assets added or removed. The result's `commit` object holds the arguments to send to the same tool to apply exactly that proposal: times such as `playhead` already resolved and `ifRevision` set. An editor that doesn't advertise dry runs gets an `unsupported_by_editor` error before any file is read or sent. The same applies to the other options an older editor would ignore: `ifRevision` on `freeze_frame`, a source contact sheet or `socialLayout` on `preview_frame`, and `resolution`, `fps` or `audioOnly: true` on `export_video`. Reload the editor tab to update it. `dryRun: false` is accepted by every tool.
- Times accept integer microseconds, `2.5s`, `1m30s`, `00:01:30.500`, `48f@24`, and `00:00:02:12@24`. Without an explicit frame rate, frame notation uses the project canvas rate. `playhead`, `end`, `cut:1`, and `beat:1` refer to the current timeline. Cuts and sorted beat markers are one-based. Add an offset with expressions such as `end-1s`. Use explicit source times for asset analysis and contact sheets.
- `preview_frame` accepts an `assetId` plus `timesUs` or `count` for a source contact sheet of up to 24 frames. The image includes source timestamps and the result includes the requested and decoded times. For a vertical timeline, pass `socialLayout` with `tiktok`, `reels`, or `shorts` to draw areas occupied by Trimo's approximate social overlays and receive title collision warnings for that frame.
- `analyze_media` reads the original asset locally. It returns RMS and sample peak in dBFS, integrated loudness in LUFS, loudness range in LU and 4x oversampled true peak in dBTP, silence windows, candidate beat onsets and sampled shot changes where the tracks support them. `kinds` picks any of `levels`, `loudness`, `silences`, `beats` and `shots`; `silenceThresholdDbfs` (default -45) and `minSilenceUs` (default 250 ms) tune silence detection. The default range is up to 60 seconds. A request with shots or a transcript can cover up to five minutes; without them it can cover up to four hours, and `wholeAsset: true` analyzes the whole file. With a transcript, `transcript.clips` maps each word to timeline time for every clip that uses the asset. `trimo analyze --asset ID --kinds silences,loudness --whole-asset true` runs the same request from the command line. Results are cached within the tab. Set `transcribe: true` to get timed speech segments and words with the existing Whisper model. Install the model from **Captions** first. Trimo downloads the model separately and runs recognition in the browser.
- A named checkpoint stores the current project state and keeps its referenced media available. Each project can store up to 20 names; `delete_checkpoint` frees one. Restore creates one undo step. Checkpoints live beside the browser's project files and stay local to that editor installation.
- `export_video` reports the finished file's duration, container, codecs, dimensions, size, sampled frame rate, bitrate and audio format where available. These values come from the exported file. A `resolution` or `fps` the project can't export, or `audioOnly` for a project with sped-up or reversed clips, fails with `unsupported_export` and a hint listing the valid choices before rendering. `trimo render` fails the same way.

`get_schema` returns the JSON schema of every edit operation (or of one, with `op`) together with the filter, adjustment, effect, transition, text style and caption style names. It needs no editor connection; `trimo schema [OP]` prints the same document.

Feed the `silence` ranges from `analyze_media` to `remove_silences`, and run `snap_cuts_to_beat` after `set_markers` ([rough cut](../../docs/agent-studio-media.md#rough-cut)).

To install the optional workflow skill in Codex or Claude Code, run the matching command. Both commands also accept `--directory SKILLS_ROOT`.

```sh
trimo skill install codex
trimo skill install claude
```

## Render from the command line

Build the trusted web distribution with `pnpm --filter @trimo/web build` and use a compatible Chromium installation. Video output requires WebGPU and the selected WebCodecs encoders. A browser can expose different codecs in headless mode. The CLI expects executable Chromium and a Trimo web build supplied by you.

```sh
trimo render --browser /path/to/chrome --web-dist apps/web/dist \
  --output edit.mp4 project.trimo

trimo render --browser /path/to/chrome --web-dist apps/web/dist \
  --resolution 720 --output clips.mp4 first.mp4 second.mp4
```

A `.trimo` input must be an exported project archive. Raw video and images go on the main track in argument order. Audio files use the audio tracks. Use `--audio-only` with `.m4a` for AAC or `.mp4` for the Opus fallback, `--overwrite` to replace an existing file, and `--timeout-seconds` to set a render deadline. The CLI prints progress to stderr and one JSON report to stdout on success. `TRIMO_CHROMIUM_PATH` and `TRIMO_WEB_DIST` can provide the two paths.

## Edit a project file headlessly

```sh
trimo inspect video.trimo
trimo --project video.trimo project inspect --detail full
trimo --project video.trimo call apply_edits --json '{"edits":[{"op":"update_clip","clipId":"clip-1","volume":0.5}]}'
trimo --project video.trimo shell
```

Use a clip ID from the inspection result. `--project PATH` accepts a `.trimo` archive or project JSON. A successful one-shot edit saves to the source file. In `shell`, `batch` and MCP sessions, edits and undo/redo are held in memory until you call `save_project_file`. Revisions and undo history are scoped to the session. Use `ifRevision` to guard edits against later changes in that session.

In MCP, call `open_project_file` with `{"path":"/absolute/path/to/video.trimo"}`, then call the same tools you use with the editor. To replace a file session with unsaved edits, save it first or pass `discardChanges: true` to `open_project_file`.

Headless sessions accept the same edit requests as the editor. `apply_edits` with `dryRun: true` returns the same proposal without changing the project, revision or undo history. Times resolve against the loaded project, and `playhead` is 0 because a file has no playback. `get_schema` works in either mode without pairing.

| Operation                   | Headless support                                                                                                                                                 |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Inspection and edits        | `get_schema`, `get_state`, `apply_edits` (including `dryRun`), `set_timeline`, and individual model edits. Refer to existing media by `assetId`.                 |
| History and diagnostics     | `undo`, `redo`, `validate_project`, `inspect_keyframes`, and `inspect_layout`. Validation checks the model and media presence, with approximate layout warnings. |
| Checkpoints                 | `save_checkpoint`, `list_checkpoints`, `restore_checkpoint`, `delete_checkpoint` and `compare_revisions`, stored in `<path>.checkpoints.json`.                   |
| Frames and rendering        | Frames, contact sheets, motion, colors, black-frame detection, audio analysis, beat detection, media analysis, playback, and export require a paired editor.     |
| Media and editor operations | Importing media, resolving stickers, generating media, editor project management, and editor feedback require a paired editor.                                   |

Saving replaces the source file atomically and preserves embedded media in archives. The first save of a migrated project keeps the original beside it as `<path>.v<old-version>.backup`. Files from newer versions are rejected on open. For a `requires_editor` error, import the saved archive into Trimo, run the command without `--project` or call MCP `connect`, and approve pairing in the editor.

## Configuration

- `TRIMO_EDITOR_URL` sets the editor URL used in the pairing link. It defaults to `https://trimo-editor.nyv.app`.
- `--editor-url URL` sets the editor URL for one run and takes precedence over `TRIMO_EDITOR_URL`.
- `TRIMO_MCP_OPEN=0` disables automatically opening the pairing link. You can also pass `--no-open`.
- `TRIMO_MCP_ALLOW_ORIGIN` adds exact origins to the editor origin allowlist. Separate multiple origins with commas; for example, `http://localhost:5173,https://preview.example.com`.

The host listens on a random port on `127.0.0.1`. Localhost editor origins are allowed for development. Other origins must be the production editor, an approved Trimo Pages preview, or an exact origin listed in `TRIMO_MCP_ALLOW_ORIGIN`.

## Development

From the repository root, install the workspace dependencies and start the web editor:

```sh
pnpm install
pnpm --filter @trimo/web dev
```

In another terminal, run the MCP server against the local editor:

```sh
cd apps/mcp
TRIMO_EDITOR_URL=http://localhost:5173 bun src/cli.ts --no-open
```

Build a standalone binary for your machine and run the tests from `apps/mcp`:

```sh
bun run build:binary --outfile=dist/bin/trimo-mcp
bun run test
```

Use an `.exe` output filename on Windows. `bun run build` still produces the bundled Node CLI for the npm package.

## Release a binary version

Update `version` in `apps/mcp/package.json` and merge the change to `main`. Tag the merged commit with the matching version and push the tag. For example, for version `1.2.3`:

```sh
git fetch origin main
git tag -a mcp-v1.2.3 origin/main -m 'Trimo MCP v1.2.3'
git push origin refs/tags/mcp-v1.2.3
```

The [binary release workflow](../../.github/workflows/release-mcp.yml) validates the tag, tests the binaries on their target platforms and publishes the assets and `checksums.txt` to GitHub Releases. The separate npm workflow remains available for package publishing.

## Security

The bridge binds only to loopback and authenticates the editor with a random, per-run token. It checks the WebSocket path, host and origin before upgrade. The editor shows an explicit consent dialog before an MCP client can read or change a project.

The editor and MCP host enforce the granted operations. With the corresponding grants, a client can import and export through local paths. Imported media streams to the editor; it is not sent to a Trimo cloud service. Do not give untrusted MCP clients access to this server, add broad origins to the allowlist, or expose the loopback bridge through a proxy.

Headless tools use the local MCP process's filesystem permissions to read and save the path you provide.
