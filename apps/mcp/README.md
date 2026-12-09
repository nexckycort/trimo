# trimo-mcp

`trimo-mcp` is a local [Model Context Protocol](https://modelcontextprotocol.io/) server for editing projects in the Trimo web editor. It runs on your computer and connects an MCP client to an open Trimo editor tab through a loopback WebSocket.

## Requirements

- Node.js 20 or newer for the published CLI.
- Desktop Chrome or Edge with the Trimo editor open. Keep the tab visible when using `preview_frame`.
- A local MCP client such as Claude Code or Codex.

## Install

Run the server directly:

```sh
npx -y trimo-mcp
```

For Claude Code:

```sh
claude mcp add trimo -- npx -y trimo-mcp
```

For Codex, add this to `~/.codex/config.toml`:

```toml
[mcp_servers.trimo]
command = "npx"
args = ["-y", "trimo-mcp"]
```

Then restart the MCP client and ask it to connect to Trimo. The server opens the editor pairing link; review the permission request and choose **Connect** in the editor.

## Tools

The server exposes 51 tools:

- Project and session: `connect`, `get_state`, `get_capabilities`, `list_projects`, `create_project`, `open_project`, `wait_until_ready`.
- Editing and timeline: `apply_edits`, `set_timeline`, `add_clip`, `move_clip`, `trim_clip`, `split_clip`, `update_clip`, `duplicate_clip`, `delete_item`, `set_clip_look`, `set_clip_framing`.
- Media: `import_media`.
- Additional edits: `set_clip_animation`, `set_transition`, `set_stabilization`, `clip_to_overlay`, `extract_audio`, `replace_media`, `add_text`, `update_text`, `style_text_range`, `duplicate_text`, `set_captions`, `add_filter_segment`, `update_filter_segment`, `set_keyframe`, `remove_keyframe`, `add_audio`, `update_audio`, `split_audio`, `set_track_muted`, `add_overlay`, `update_overlay`, `set_canvas`, `set_markers`.
- Playback and history: `seek`, `play`, `pause`, `undo`, `redo`.
- Output and clip jobs: `export_video`, `preview_frame`, `reverse_clip`, `freeze_frame`.

The plan's acceptance count says 49. The registered list has 51: it starts with the 46 non-byte tools, adds `import_media`, then adds all four output and clip-job tools (`export_video`, `preview_frame`, `reverse_clip`, `freeze_frame`). The acceptance count appears to omit two of those four layer-7 tools.

## Configuration

- `TRIMO_EDITOR_URL` sets the editor URL used in the pairing link. It defaults to `https://trimo-editor.nyv.app`.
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

Build the bundled Node CLI and run its tests from `apps/mcp`:

```sh
bun run build
bun run test
node dist/cli.js --version
```

## Security

The bridge binds only to loopback and authenticates the editor with a random, per-run token. It checks the WebSocket path, host and origin before upgrade. The editor shows an explicit consent dialog before an MCP client can read or change a project.

An approved MCP client can import files by local path and export to a local path when you call those tools. Imported media streams to the editor; it is not sent to a Trimo cloud service. Do not give untrusted MCP clients access to this server, add broad origins to the allowlist, or expose the loopback bridge through a proxy.

Publishing is configured as a manual GitHub Actions workflow and is not triggered automatically.
