# Android effects playback — Xiaomi validation, 2026-12-12

Device: Xiaomi 11T Pro (2107113SG), Android 14, connected over USB. All runs used ARM64 release builds with R8. No emulator was used. Existing projects, media and settings were preserved; each automated case imported a new test project. The reporter's original phone and project were unavailable.

## Reproduction and causes

The previous clean candidate passed a test that reused one source six times, including completion and replay (run `01a26a80-0691-74c3-905b-3ec6fd8737b7`). It still froze or darkened the picture with six distinct rotated 4K sources and 720 × 1280 proxies after Glitch → VHS → Sparkle. The advancing UI counter did not prove that video frames were moving.

Temporary queue inspection identified two problems:

1. Internal gap bitmaps output at 16 × 16, while clips output at the preview canvas size. Upstream `TexturePool.ensureConfigured` deletes even in-use textures when that size changes. A capacity-two preprocessor pool had three compositor references, including the same texture ID twice. Secondary gaps now use `Presentation` to retain the canvas output size. The primary transparent clock stays at 16 × 16 because its size never changes. Instrumented checks after normalization showed two distinct queued textures per input, but playback still failed.
2. With video prewarming disabled, a video renderer following a gap can be enabled with `mayRenderStartOfStream=false`. Upstream activates its real video sink only on start, after the codec has already been initialized with a placeholder surface; the non-prewarming path never replaces that surface. Captures showed five registered frames and zero available surface frames, while the new sampler had never received an image. The sequence renderer now activates the real sink before enabling the codec whenever prewarming is disabled.

An experiment enabling per-stream media progression aligned the internal player clocks but still failed the preview pixel comparison. That option was removed. The final candidate includes the surface and texture corrections, together with the earlier stream-end, serialized redraw and duration-bound transport changes described in [the December 11 investigation](android-effects-2026-12-11.md).

## Regression and results

The checked-in archive now contains six separate media entries, with alternating Glitch, VHS and Sparkle and five 500 ms dissolves, totaling 21.5 s. The test changes Glitch → VHS → Sparkle on a selected clip, compares preview pixels across later cuts, checks playback completion, then plays again and pauses to read the native position. A new case begins from the first clip to cover decoder changes across every gap.

| Check | Before the surface correction | Clean final candidate |
| --- | --- | --- |
| Distinct sources, effects from the first clip | Fail: preview pixel difference 0 | Pass, including completion and replay |
| Distinct sources, effect changes before a transition | Not validated with distinct files | Pass, including completion and replay |
| Distinct sources, effect changes inside a transition | Not validated with distinct files | Pass, including completion and replay |
| Rotated 4K originals with 720 × 1280 proxies | Fail: dark/frozen picture | Pass: movement through later cuts, completion and replay |
| Close and reopen the 4K project | — | Pass: source frame, Sparkle selection and 4 s position restored |
| Mobile unit tests | — | 334 passed |
| Native JVM tests | — | 23 passed |
| E2E types, lint and format | — | Passed |
| ARM64 release with R8 | — | Built successfully |

The same regression failed on the normalized-texture candidate in runs `01a26a9c-bb66-75f1-8abe-e4bbfcc5a19a` and `01a26aa0-251b-788b-8661-11d053d92a41`, with a preview pixel difference of zero. The final clean run is `01a26aa5-cd23-7e61-b52f-56de1b8a74bf`: all three tests passed in 130.25 s.

The 4K screen recording shows different source frames at 31.00 s (project 11 s), 36.01 s (project 16 s) and 41.00 s (project 21 s). Play is restored at the end; replay shows Sparkle on the first clip at 81.00 s (project 1 s), then Pause settles at project 4 s. The recording has no audio track, so this review does not establish audio continuity. The same 4K project was then closed and reopened; its frame, effect selection and position were retained.

## Build and limits

Patched modules: common `1.11.1-trimo.2`, exoplayer `1.11.1-trimo.4`, effect `1.11.1-trimo.10`, transformer `1.11.1-trimo.2`. The clean APK's DEX files were checked for the temporary inspector and its file markers; neither remained. No diagnostic ProGuard rules were used for that build.

APK SHA-256: `1115ee0a131ac096f9107d1d79c5b40b2c7b6535c75e887d3235cb78c9ee13b8`.

Native iterations reused the unchanged release JavaScript bundle. The data-preserving phone command is documented in [testing](../testing.md#effects-regression-on-a-phone).

One editing sample measured 272,281 KiB total PSS (about 266 MiB). This six-clip functional project is not the ten-clip 1080p memory benchmark. Timeline jank, scrub latency, first-frame latency, cold start and project-open budgets were not remeasured. The Xiaomi is a high-end device and cannot establish the low-device budgets in [performance](../performance.md). This investigation does not validate 4K export or every effect combination on other phones.
