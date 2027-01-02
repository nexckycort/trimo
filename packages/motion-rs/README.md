# motion-rs

The stabilization motion estimator ([ADR 11](../../docs/adr/0011-stabilization.md), [estimator](../../docs/adr/0011-stabilization-estimator.md)). One Rust crate, `trimo-motion`, shared by the web and Android so both measure camera shake the same way. iOS still uses Vision.

For each pair of consecutive frames it returns the camera's similarity motion (shift, rotation and scale) and a confidence, or a cut when the frames don't match. Smoothing and cropping happen later, in `core`.

## How it works

- **Luma pyramid:** every frame becomes a 4-level grayscale pyramid. The web hands it RGBA or the Y plane (`luma.rs`); Android hands it the Y plane read on the GPU.
- **Initializer:** corners picked per grid cell (`features.rs`), tracked with pyramidal KLT (`track.rs`) and fit with RANSAC (`similarity.rs`).
- **Refine:** a direct coarse-to-fine photometric fit (`refine.rs`). Rotation and scale are kept only when they lower the residual by more than 1%.
- **Speed:** SIMD128 on the web and NEON on Android (`simd.rs`). The Android build is `no_std`, with no allocations per frame.
- **Panics:** on Android a panic aborts, and `android/nexo_panic.rs` names its source line in the crash report. It is a `no_std` port of the `rust/nexo_panic.rs` that ships with `@nexckycort/nexo`: check it when updating the SDK. Formatted messages are replaced by `Panic`, as in the original.

## Builds

| Platform | Target                                                                           | Shipped to                                                                           | Bindings                                         |
| -------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------ |
| Web      | `wasm32-unknown-unknown`                                                         | `packages/web-engine/src/motion/motion.wasm`                                         | `wasm.rs`, read by `motion/estimate.ts`          |
| Android  | `aarch64-linux-android`, `thumbv7neon-linux-androideabi`, `x86_64-linux-android` | `apps/mobile/modules/trimo-engine/android/src/main/jniLibs/<abi>/libtrimo_motion.so` | `android.rs`, read by `NativeMotionEstimator.kt` |

The builds are checked in, so the app and the web don't need Rust to build. They are byte-reproducible: Rust is pinned in `rust-toolchain.toml` and the NDK in `build.ts`.

## Commands

```sh
cd packages/motion-rs
cargo test --target x86_64-unknown-linux-gnu
cargo fmt --check
cargo clippy --release --target aarch64-linux-android -- -D warnings
bun build.ts            # rebuild every target and copy it to where it ships
bun build.ts web        # or only one platform: web, android
bun build.ts --check    # fail if a checked-in build differs from the source
```

Android builds need NDK 27.1.12297006 (`ANDROID_NDK_HOME`, or `$ANDROID_HOME/ndk/27.1.12297006`).

After changing the estimator, rebuild and commit the builds in the same PR: the `motion-rs` CI job runs `--check`. A change to its output also means bumping the estimator name (`motionEstimator` in `apps/web/src/editor/stabilize/motion-analyzer.ts`, `MOTION_ESTIMATOR` in `apps/mobile/src/editor/stabilize/motion-estimator.ts`), so motion tracks analyzed by the old one are redone.
