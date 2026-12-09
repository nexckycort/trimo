# 12. Local MCP agent bridge

## Decision

Trimo exposes a local Model Context Protocol server for controlling the web editor. The MCP server listens only on `127.0.0.1` and accepts a WebSocket at `/trimo`; it does not expose project or media APIs over HTTP. The editor connects to that fixed loopback address after the user approves a pairing link or enters a pairing code.

Each server process creates a random 256-bit token. The pairing code contains the ephemeral port and token, and the first WebSocket message must authenticate with that token. The host also checks the request path, exact loopback `Host`, and an origin allowlist before upgrading the connection. A new authenticated tab replaces the previous tab. Pairing is retained in session storage only after consent and is removed when the user disconnects.

The editor checks Chrome's `loopback-network` permission before opening the socket. A permission prompt is started only from a user click. A denied permission is shown with instructions to change the site's network access setting. Development on a loopback origin does not request this permission.

The bridge uses a versioned JSON protocol for requests, responses, progress, cancellation, and connection status. Media and export bytes use bounded binary WebSocket streams with acknowledgements; they do not pass through JSON or an HTTP endpoint. Commands validate input at the boundary, report structured errors, and use project revisions to reject stale edits.

## Why

The editor runs in the browser and owns the project, media files, playback, and export. A local MCP process can coordinate an agent with that existing state without introducing a cloud service or making media accessible to another host. Loopback binding, an unpredictable per-process token, browser consent, an origin allowlist, request validation, and explicit disconnect keep the control channel local and user initiated.

## Consequences

- The MCP host and the editor must run on the same computer, and the editor must be open for commands to work.
- The browser connects only to `127.0.0.1`; pairing data never supplies a host name.
- A future Content Security Policy must allow `ws://127.0.0.1:*` in `connect-src`.
- A closed or replaced editor connection fails in-flight commands rather than retrying an edit whose result may be unknown.
- New protocol commands and streamed data must preserve schema validation, cancellation, flow control, and the loopback security checks.
