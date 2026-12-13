# 14. Agent inspection, checkpoints and headless export

## Decision

Use the existing editor and WebCodecs engine for agent edits and media processing. Keep normalized integer microseconds on the bridge. The MCP server resolves readable time inputs once and uses the same revision for referenced edit positions. Numeric inputs continue to use microseconds.

Pairing grants read access. The editor sends optional edit and export grants in the authenticated handshake and can update them during the session. The host checks grants before dispatch and local path access. The browser checks at dispatch and aborts affected work when permissions are removed. A legacy editor with the original full-access consent sends no grants.

Dry runs use the existing batch engine against a proposed snapshot. New files are streamed to a staging directory, probed and removed on completion. Dry runs avoid project commits, proxy scheduling and history updates. The editor advertises them as the `edit.dryRun` feature in its hello message, and the MCP server refuses a dry run to an editor that doesn't, so an older editor never commits one. The same mechanism covers the other options an older editor would silently ignore: `jobs.freeze.ifRevision`, `frame.capture.source`, `frame.capture.socialLayout` and `export.exactSettings` (an explicit resolution, frame rate or audio-only request that must fail instead of falling back). The protocol version stays at 1. Staged dry-run files left behind by a closed tab are removed when the editor next connects to an agent. Checkpoints are versioned project snapshots stored in OPFS alongside their project, scoped by project ID. Each one has a metadata file with its name, revision and time, so listing never decodes snapshots. Their assets participate in orphan checks, and restore goes through normal undo.

Contact sheets and media analysis run on demand in workers. Contact sheets hold one reused tile and a bounded output canvas. Audio levels use decoded PCM. Shot detection samples reduced frames, and speech recognition reuses the installed Captions model. Analysis results use a bounded in-memory cache per tab keyed by the project, original file metadata and requested range.

The headless CLI starts a loopback HTTP server for a trusted local web distribution and launches an explicitly supplied Chromium executable with a temporary profile. A random token authenticates the input, output and event routes. The page uses the same import, stabilization and export code as the editor. The CLI publishes the staged output after checking the report against the received size. The browser profile and staged output are removed when the command ends.

## Consequences

- Agent inspection adds no work to the timeline or playback hot paths when idle.
- Shot and beat times are editorial suggestions. Source RMS and sample peak are dBFS measurements. Integrated mono and stereo loudness follows the gated measurement in [ITU-R BS.1770-5 Annex 1](https://www.itu.int/rec/R-REC-BS.1770-5-202311-I/en). The export report is derived from container metadata and sampled video packets.
- Social overlays estimate the areas occupied by each layout. Collision warnings apply to the sampled time and use the editor's approximate text bounds.
- Headless video export requires WebGPU and platform WebCodecs support in the chosen Chromium build. Audio export requires an available audio encoder. Headless export uses platform decoders and skips the editor's optional HEVC fallback. See [ADR 7](0007-web-engine.md) and [ADR 13](0013-web-hevc-fallback.md).
