# 11. Stabilization: the estimator and its budget

Part of [ADR 11](0011-stabilization.md): the estimator Android and the web share (`packages/motion-rs`, estimators `android4` and `web3`), what a frame costs on each platform, and how far that is from what decoding alone costs.

## The estimator

One frame pair at the analysis size (at most 320 px), nothing allocated per frame.

1. **Pyramid and tone.** Four levels of 2 × 2 averages; each frame's mean and contrast, so the fit sees both frames at one brightness.
2. **Direct fit, coarse to fine** (`refine.rs`, `template.rs`). Gauss–Newton on the pixels themselves, no corners: a shift at level 3, a similarity at level 2, then rotation, scale, shift, brightness and gain at level 1. The previous frame is the template: per run of 4 pixels it stores the value, the gradient and the Jacobian columns once (inverse-compositional), keeps only runs with texture, and every pass reads the current frame with one 4-lane bilinear load per run (NEON, SIMD128, SSE2). The Hessian is built once per level.
3. **Weights.** Each residual is divided by `√(gradient² + 1024)`: strong edges count more than faint texture, but boundedly. Huber by the median residual (a histogram over one pixel in sixteen), never under 0.25, and nothing beyond 6 thresholds pulls at all. Borders weigh up to 2×. With the gradient floor at 16 a high-contrast subject moved the estimate less, but on real footage with large moving subjects the estimate flipped between layers; with 1024 and a lower Huber floor both hold.
4. **Simplest model.** At level 1 the rigid motion and the pure shift are solved from the same Hessian by projection, and the simplest within 1% of the residual wins; rolls or zooms over 0.05 a frame are clamped at confidence 0.5.
5. **Polish at full size.** The eighth of the level 1 runs with the most gradient energy, only where that fit kept every pixel, are solved once more at level 0 with the kept model, and the result stands if it moved under 1 px. This is what takes the error from about 0.1 px to 0.025 px of the analysis frame.
6. **Fallback.** If the direct fit is clamped or under 80% of its pixels end within 12 grey levels, the frame goes the old way: the strongest Shi–Tomasi corner of each 6 px cell of level 1, the best 96 tracked with pyramidal Lucas–Kanade both ways, 64 seeded 2-point RANSAC rounds for a similarity (the previous motion is kept unless a rival explains 20% more), and that seeds steps 3–5. On easy footage 1% of the frames fall back, in a night crowd 20%.
7. `confidence` is `0.5 + 0.5 · share` of pixels within 12 grey levels. If no fit holds, the corners' fit stands as a shift; a frame with fewer than 8 inliers, under 30% inlier weight or under 20% surviving tracks is the identity at 0, and the last case with at least 16 corners is a `cut`.

Subsampling the pixels (a lattice, or jittered) was tried and dropped: the error grew with every pixel skipped, so the passes are dense and fast instead.

## What a frame costs

The same 60 s synthetic clip everywhere (1,800 frames, 7 Hz jitter on a 1.3 Hz sway). "Before" is the corner fit plus refinement of estimators `android3` and `web2`.

Estimator alone, µs per frame pair at 320 × 180:

| Where | Before | After | |
| --- | --- | --- | --- |
| Desktop x86-64, native (SSE2) | 1,062 | 193 | 5.5× |
| Snapdragon 888, big core, arm64 | 1,858 | 392 | 4.7× |
| Snapdragon 888, little core, arm64 | 9,097 | 1,844 | 4.9× |
| Snapdragon 888, big core, armeabi-v7a (no stable NEON intrinsics, autovectorized) | 3,350 | 1,350 | 2.5× |
| V8, wasm, alone | 1,156 | 255 | 4.5× |
| Chrome worker, while decoding | 2,075 | 500 | 4.1× |

Before, on the big core: pyramid 52, tone 54, corners 255, tracking 586, RANSAC 16, refinement 893. After: pyramid 12, tone 11, levels 3 and 2 about 50, level 1 about 135, model choice and polish about 150 (the rest is the fallback on the frames that take it).

A frame pair cannot cost under about 25 µs on that core while every pixel is read (pyramid and tone alone are 23), so 100× over 1,858 µs does not exist at this analysis size; a fit that reads each level 1 pixel a dozen times lands in the hundreds. A smaller analysis size would be faster and measurably worse.

**Web**, Chrome 158 headless on a desktop, the 720p clip, µs per frame in the worker:

| Stage | Before | After |
| --- | --- | --- |
| Waiting for the decoder | 263 | 358 |
| `copyTo` of the I420 frame into wasm memory | 131 | 135 |
| 4 × 4 box average to 320 × 180 | 230 | 219 |
| Estimate | 2,075 | 500 |
| Whole analysis, end to end | 4.7–5.2 s | 2.3–2.8 s |
| Decoding alone, same worker | | 1.2 s |

**Android**, Snapdragon 888, the 720p proxy of the 1080p clip. The app could not be timed after the change (see below), so this is the analyzer's loop as an `app_process` program pinned to the big cores, µs per frame:

| Stage | Before | After |
| --- | --- | --- |
| Queueing input | 2,049 | on the feeder thread |
| Waiting for output | 468 | 120 |
| Releasing to the surface | 766 | 184 |
| `updateTexImage` | 252 | 97 |
| Draw | 66 | 25 |
| Readback | 1,353 | 279 |
| Unpacking to floats | 1,843 | in the estimate |
| Estimate | 4,831 | 460 |
| Whole analysis | 21.0 s | 2.1 s |
| Decoding alone | 2.6 s | 1.5 s |

The harness is harsher than the app on the old loop (interpreted Java, no top-app boost, so the cores idle at low frequency between binder calls): the app itself took 9.6 s before. The new loop takes 2.7 s and 2.9 s there (two runs, the `TrimoMotion … took` log of a release build), 3.4× less; what the harness shows is where the time went (input queued between outputs, a stalling `glReadPixels`, a decoder paced for playback) and that each fix removes it: the operating rate takes decoding alone from 2.6 s to 1.5 s, the feeder thread takes the 2 ms of input queueing out of the loop, and the asynchronous readback with a flush cuts the readback 5×.

What is left over decoding alone is the estimate itself, run between frames: 0.46 ms on Android, 0.86 ms of worker time against 0.64 ms of decode on the web. A thread of its own for the estimate (a second worker on the web) would bring both to within about 10% of decoding alone; it is not done. Decoding fewer frames is not on the table: every frame up to 60 fps is measured.

## How close the estimate is

Against the known crop path of the synthetic clip, as the RMS error of the worst frame corner per step, in px of the 1920 px picture:

| | Before | After |
| --- | --- | --- |
| H.264 clip, 320 px analysis | 0.58 | 0.14 |
| Lossless frames, 320 px analysis | 0.59 | 0.13 |
| Lossless frames, 640 px analysis | 0.16 | 0.04 |
| The phone's whole pipeline (decoder, GL luma, JNI) | | 0.15 |
| Steps given a roll or a zoom that was not there | 268 and 165 of 1,799 | none |

Compression costs nothing; the analysis size is the limit, and 0.14 px is 1/43 of an analysis pixel. Analyzing at 640 px would reach 0.04 at 4× the time per frame. Earlier figures for this clip (1.2 px here, "0.8 px at p50" on the web) compared against `floor` of the crop path at `k · 33,333 µs`, but FFmpeg's `crop` rounds and evaluates at `k / 30`: that comparison cannot read under about 1 px however good the estimate. `bench:motion` now rounds and reads 0.03 px at p50 and 0.35 px at worst on the 1280 px clip.

The synthetic clip is a pure shift of a flat scene. On real handheld footage there is no known path, so each clip is analyzed as shot and again with a known integer crop shake added; the difference between the two tracks must be the added shake. In px of the cropped picture, over 599 steps:

| Clip | Before: p50, p95, steps over 2 px | After: p50, p95, steps over 2 px |
| --- | --- | --- |
| Telephoto city view, a hand and a camera in the foreground (640 × 360) | 0.12, 0.22, 0 | 0.05, 0.11, 0 |
| Soldiers marching past a panning camera, dusk (1080p, 24 fps) | 0.43, 1.90, 27 | 0.29, 2.08, 33 |
| Night market walk, people filling half the frame (720p, 60 fps) | 0.27, 1.58, 14 | 0.23, 2.08, 36 |
| Bus station walk, parallax (720p, 60 fps) | 0.21, 0.47, 5 | 0.07, 0.36, 5 |

The median is better everywhere and the clean clips are 2–3× closer. Where moving people cover much of the frame, the tail is no better and on the night clip worse: on those steps the two runs settle on different motion layers, and the corner fit of the old estimator was steadier there. The track of the night clip as shot is still smoother than before (0.30 against 0.34 px per frame of second difference at 640 px), the marching one slightly rougher (0.17 against 0.16). The clips are Wikimedia Commons files ("Dundee Alexander Street Hilltown Multis Demolition 2011 (short version)", "Sunset March across Nijmegen (1024973)", "Night Walk in Tehran City", "Shivaji Nagar Bus Station Bangalore"); they are not in the repository.
