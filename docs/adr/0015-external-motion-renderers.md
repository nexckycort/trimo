# External motion renderers

## Decision
Allow external local render tools (FFmpeg with librsvg, FFrames via Cargo) on the MCP host or developer workstation. They generate intermediate assets outside the editor. This is an explicit exception to the platform-codecs-only policy for external authoring, not for bundled playback/export codecs. Normal Trimo preview and export remain unchanged. No FFmpeg, Rust executable, or FFrames binary is distributed in the app or project archive.

## Consequences
Complex effects can be rendered locally without server infrastructure. The author is responsible for installing, reviewing and licensing their external tools. Generated images and videos enter the existing upload and asset pipeline. Future native or browser integration requires separate profiling and license review. See [Motion graphics](../motion-graphics.md).
