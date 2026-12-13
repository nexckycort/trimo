# External motion renderers

## Decision
Allow external local render tools (FFrames via Cargo) on the MCP host or developer workstation. They generate intermediate assets outside the editor. This is an explicit exception to the platform-codecs-only policy for external authoring, not for bundled playback/export codecs. Normal Trimo preview and export remain unchanged. No FFrames binary is distributed in the app or project archive.

Nothing else the MCP does depends on a tool the user installs. An earlier version of this ADR also allowed a system FFmpeg with librsvg to rasterize route, waveform and vector graphics and to encode the audio visualizer. It contradicted [ADR 1](0001-platform-codecs.md) and asked non-technical users to install it, so it was removed:

- Graphics are rasterized by `packages/graphics-rs`, dependency-free Rust compiled to WebAssembly with a plain C ABI, built by a pinned toolchain, checked in at `apps/mcp/src/graphics/graphics.wasm` and compared by CI, like the stabilization estimator in [ADR 7](0007-web-engine.md). `trimo-mcp` instantiates it in Node or Bun and embeds it in the standalone binary.
- The audio visualizer is rendered by the connected web editor as a derived media job, next to reverse and cutouts: Mediabunny decodes the audio, a 2D canvas draws the bars and the platform's WebCodecs H.264 encoder (hardware when available) writes the MP4 to OPFS. A native timeline element drawn live by the compositors would need an engine schema change and Swift, Kotlin and web implementations, a project-file migration and a way to read audio in each compositor, and would not export the same on a device that cannot decode the source quickly; a rendered clip works with every existing preview, export and undo path and can be revisited if live visualizers become a product feature.

## Consequences
Complex effects can be rendered locally without server infrastructure. The author of an FFrames project is responsible for installing, reviewing and licensing it. Generated images and videos enter the existing upload and asset pipeline. The visualizer needs the editor to be connected and renders one job at a time in its derived-job queue. Future native or browser integration of FFrames requires separate profiling and license review. See [Motion graphics](../motion-graphics.md).
