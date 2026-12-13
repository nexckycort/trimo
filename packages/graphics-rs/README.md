# trimo-graphics

Dependency-free Rust rasterizer for the vector shapes behind Trimo's motion graphics: rounded rectangles, ellipses, rings, polygons and round-capped polylines, painted source-over in order with 4×4 supersampled edges into a straight-alpha RGBA image, then written as a PNG (stored DEFLATE blocks, no compression).

It is compiled to `wasm32-unknown-unknown` with a plain C ABI and no imports (no WASI, no JS glue), and `trimo-mcp` instantiates it in Node or Bun. The build is checked in at `apps/mcp/src/graphics/graphics.wasm` and embedded in the standalone `trimo` binary, so nobody needs FFmpeg, librsvg or a Rust toolchain to add a route, a waveform or a vector scene.

`packages/core` (`GraphicShape`) describes the shapes, and `apps/mcp/src/graphics/rasterize.ts` encodes them as a flat list of numbers: per shape a kind (1 rect, 2 ellipse, 3 ring, 4 polygon, 5 polyline), an RGB color and the geometry (`src/wire.rs` is the decoder and documents nothing the tests don't pin down). The renderer rejects anything out of bounds: at most 4096 px a side, 512 shapes, 1024 points per path, finite numbers and whole-number colors.

```sh
cargo test --locked --manifest-path packages/graphics-rs/Cargo.toml
bun packages/graphics-rs/build.ts           # rebuild apps/mcp/src/graphics/graphics.wasm
bun packages/graphics-rs/build.ts --check   # what CI runs: fails when the checked-in build is stale
```

The toolchain is pinned in `rust-toolchain.toml`. The `graphics-rs` job in `.github/workflows/quality.yml` formats, lints, tests and compares the build.

The editor animates the PNGs with its own transforms: each unique shape list is rasterized once per call.
