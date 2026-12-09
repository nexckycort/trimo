# trimo-mcp

The local MCP server connects an agent to the Trimo web editor over a loopback WebSocket. The server binds only to `127.0.0.1`; the editor asks for explicit consent before connecting.

Run from this package with `bun src/cli.ts --no-open`. The package is built as a Node 20 CLI with `bun run build`.
