# trimo-graphics

Dependency-free Rust geometry, deterministic keyframe sampling and CPU rasterization for motion graphics. This is a separate crate from the existing `motion-rs` stabilization library. It exposes a Rust library and a command-line executable. The optional native executable can be used by Trimo MCP; Android/iOS/WASM bindings have not yet been linked into the editor.

```sh
cargo test --locked --manifest-path packages/graphics-rs/Cargo.toml
cargo build --release --locked --manifest-path packages/graphics-rs/Cargo.toml
export TRIMO_GRAPHICS_BIN="$PWD/packages/graphics-rs/target/release/trimo-graphics"
"$TRIMO_GRAPHICS_BIN" raster ring '#ffb454' /tmp/ring.png
```

The `shape` command returns canonical, restricted SVG for parity with the TypeScript scene builder. `raster` writes a straight-alpha 512×512 RGBA PNG directly in Rust. `render_scene` is a pure library API for compositing multiple animated layers at a supplied integer microsecond time. It uses bounded dimensions, source-over alpha blending, inverse transforms and 2×2 subpixel coverage; it does not depend on the previous frame. The native renderer is CPU-based, not Skia/GPU. The current PNG encoder uses stored DEFLATE blocks and prioritizes portability over compression. In the MCP path each unique static primitive is rendered once and the editor animates transforms using its existing native/web compositors. The full-scene Rust sampler is not currently called during editor playback.
