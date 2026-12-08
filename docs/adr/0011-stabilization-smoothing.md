# 11. Stabilization: smoothing

Part of [ADR 11](0011-stabilization.md): how a motion track becomes a stabilization file (`stabilization-smoothing.ts`: `stabilizationOf(track, strength)`, `stabilizationSteps`). It runs in `core`, so iOS, Android and the web smooth alike.

O(n) per channel (`dx`, `dy`, `rotation`, `ln scale`), each with its own window:

1. **Shots.** A sample flagged `cut` starts a new shot when it is confident or both its neighbours are (an unestimated cut frame is normal; a run of unestimated frames is a whip pan, a gap). So does the first confident sample after more than 0.5 s without one. Inside a shot, a sample under `MIN_MOTION_CONFIDENCE` **holds the previous step** (a pan keeps panning) instead of counting as still. A confident sample with `|dx|` or `|dy| > 0.25`, `|rotation| > 0.35` or `|ln scale| > 0.25` is a cut too; so is an isolated spike: its size (the largest of the four) is over 0.03 and over 6× the larger of its neighbours' sizes and 0.002 (an analyzer glitch in a still shot). A cut starts a new shot and its own step counts as the identity. **Each shot is smoothed on its own**, so motion never bleeds across a cut.
2. The path of a shot is the running sum of its steps.
3. **Velocity-adaptive window** (after Gyroflow). The speed at a sample is the path's change over ±250 ms of real time, per second. The window goes linearly from `smoothingUs(strength)` (150 ms at strength 0, 1 s at 1) when still, down to 0.15 of it at or above 0.25 frame per second (radians per second for rotation, `ln scale` per second for zoom): a deliberate pan is followed within about 0.1 s, slow drift and shake get the long window. The window is turned into a radius in samples with the local mean interval, then a sliding minimum and one box pass (both ±250 ms) make it shrink a little before a pan starts and change smoothly.
4. Smooth with three passes of a box filter of that per-sample radius (near Gaussian, prefix sums), reflecting the path through each end of the shot (`v[−j] = 2·v[0] − v[j]`), so a steady pan stays a steady pan to the first and last frame. When the shot's intervals vary by more than 1% (variable frame rate), the times get the same passes and each smoothed value is moved along the local slope to the frame's own time, so a pan steady in time stays steady.
5. Residual = smoothed − path (`scale = exp` of its channel): where the picture would have to move, in fractions of the source.
6. **The shift is measured in the zoomed picture.** The engines show `source(p) = c + R(−rotation) · (p − c − t) / (zoom · scale)`, so a scene point moves `zoom ·` its source motion on screen and the shift that cancels a residual `r` is `t = zoom · r`. `zoomFor(residual)` is the zoom a residual needs once its shift is scaled by that same zoom: the solution of `zoom = requiredZoom({ t: zoom · r, rotation, scale })`, which is closed-form: with `u = cos·tx + sin·ty / aspect` and `v = cos·ty − sin·tx·aspect`, it is `max((|cos| + |sin| / aspect) / (scale − 2·|u|), (|cos| + |sin|·aspect) / (scale − 2·|v|))`. `requiredZoom(correction, aspect)`: with corners `(±½, ±½)`, `x = (cornerX − tx) · aspect`, `y = cornerY − ty`, it is the largest over the corners of `max(2·|cos·x + sin·y| / aspect, 2·|cos·y − sin·x|) / scale`. `maxStabilizationZoom(strength)` = `1.04 + 0.11 · strength`.
7. **Zoom target**: the smallest zoom that at most 2% of the samples need more than (a histogram in 1e-4 bins, O(n)), capped by `maxStabilizationZoom`; under 50 samples, the largest need, capped. A single bump or a short violent stretch doesn't raise the zoom of the whole asset: those samples get a shorter window instead.
8. **Window ladder.** While some sample of the last rung needs more than the target, steps 3–5 run again with the long window at 0.5, 0.25 and 0.15 of `smoothingUs` (the pan window stays put, so the last rung treats everything as a pan); a final rung is no correction. Each sample takes the first rung that fits and, by bisection (12 steps), the blend with the rung before it that still fits. The levels then get a sliding maximum (± the strength window) and three box passes with held ends, and the residual is the blend of the two rungs around each level. A sway wider than the crop is followed, and the jitter riding on it still goes: scaling the whole correction down instead (what version 2 did) left that share of the jitter in.
9. A blend can still stick out (the fit is not convex with a roll): where it does, find by bisection the largest gain in 0–1 that, multiplied into the residual, fits, and replace the gains by a sliding minimum (± the strength window) followed by one box pass with held ends.
10. `tx`, `ty` = residual · gain · the largest `zoomFor` of the final residuals; `rotation`, `scale` = residual · gain. `zoom` = the largest `requiredZoom` of the rounded corrections, at least 1, rounded up to 1e-4.

Smoothing and zoom cover the **whole asset**, not the clip's trimmed range: trimming or splitting never changes the picture, both halves of a split match at the cut, and no edit rewrites a file.

`stabilizationSteps` is the same computation as a generator that yields between its O(n) passes (70 to 90 per track); `stabilizationOf` runs it to the end. Both apps drive the generator with a macrotask between steps, so the JS thread never blocks for a whole track.

## What is left after smoothing

Measured on the synthetic 60 s clip of `bench:motion` scaled to 1080p (a crop path of ±127 px by ±82 px, 7 Hz jitter on a 1.3 Hz sway, far rougher than a hand), as the mean second difference of where a scene point lands, in px per frame at 640 px wide. The export was measured by running the estimator over it; vidstab's own motion search reads 39% high on the source (21.7 against the true 15.58) and about 2× high on a stabilized export.

| At Recommended (0.6) | Jitter | Share of the source |
| --- | --- | --- |
| Source | 15.58 | 100% |
| Version 2, exported on a Snapdragon 888 | 4.26 | 27% |
| of which the shift not scaled by the zoom | 1.36 | |
| of which one gain for the whole correction | 2.90 | |
| Version 3, same track | 0.81 | 5.2% |
| Version 3, exported on the same phone | 0.82 | 5.3% |
| Smoothest path the 1.106 crop allows (least squares of the second difference inside the crop) | 0.53 | 3.4% |
| Version 3 at Most stable (zoom 1.148; version 2: 2.37) | 0.37 | 2.4% |

That export follows the path its file implies to 0.05 px per frame, and vidstab reads 3.79 on it where it read 8.12 on the version 2 export. The measured track against the true one changes these by under 0.01: the estimate is no longer what limits the result, the crop is. No smoother can go under the floor row without cropping more, so the 5× over version 2 is most of what was there to win (8× was the ceiling). On real handheld footage (four clips: a telephoto city view, marching soldiers, a night market walk and a bus station walk) the shake is 50–90× smaller than the synthetic one (0.17–0.30 at the source), the crop is never the limit and version 3 leaves 0.031–0.141 where version 2 left 0.035–0.163.
