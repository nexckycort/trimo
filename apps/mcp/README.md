# trimo-mcp

`trimo-mcp` is a local [Model Context Protocol](https://modelcontextprotocol.io/) server for editing projects in the Trimo web editor. It runs on your computer and connects an MCP client to an open Trimo editor tab through a loopback WebSocket.

## Requirements

- Desktop Chrome or Edge with the Trimo editor open. Keep the tab visible when using `preview_frame`.
- A local MCP client that supports stdio, such as Claude Code or Codex.
- Linux (glibc) or macOS on x64 or arm64, or Windows on x64. The Linux and macOS installer uses Bash, curl, standard shell utilities and either `sha256sum` or `shasum`.

## Install

The installer will be available after the first `mcp-vX.Y.Z` release is published. On Linux and macOS, run:

```sh
curl -fsSL https://raw.githubusercontent.com/nexckycort/trimo/main/apps/mcp/install.sh | bash
```

The script verifies the SHA-256 checksum and installs the executable in `~/.local/bin` without sudo. The binary includes its runtime. Installation only copies the executable. To install a specific release, pass its version to Bash:

```sh
curl -fsSL https://raw.githubusercontent.com/nexckycort/trimo/main/apps/mcp/install.sh | TRIMO_MCP_VERSION=1.2.3 bash
```

On Windows, once a release is available, download `trimo-mcp-windows-x64.exe` and `checksums.txt` from its assets. Compare `Get-FileHash .\trimo-mcp-windows-x64.exe -Algorithm SHA256` with the matching entry, then save the verified executable as `trimo-mcp.exe`.

## Connect your MCP client

Use `trimo-mcp --version` to confirm the binary is available on your PATH. If your client has a different PATH, use the absolute path to the installed executable as its command.

For Claude Code:

```sh
claude mcp add trimo -- trimo-mcp
```

For Codex, add this to `~/.codex/config.toml`:

```toml
[mcp_servers.trimo]
command = "trimo-mcp"
```

Or add it from the command line:

```sh
codex mcp add trimo -- trimo-mcp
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

An approved MCP client can import files by local path and export to a local path when you call those tools. Imported media streams to the editor; it is not sent to a Trimo cloud service. Do not give untrusted MCP clients access to this server, add broad origins to the allowlist, or expose the loopback bridge through a proxy.
