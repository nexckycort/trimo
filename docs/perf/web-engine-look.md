# Web engine look effects

Preview and offline export use the same renderer and still-image upload path. A clip's preset and adjustment matrix share a layer draw with its LUT and vignette. Android's SDR preset clamp is preserved when a LUT or vignette follows the preset. Preview draws the remaining grade while a LUT loads and refreshes when the LUT is ready. Export waits for the LUT. An overlay's adjustment, chroma key and mask use the same layer shader. Active filter-lane ranges are half-open in composition time. Overlapping segments multiply their matrices in timeline order, and the renderer applies the combined matrix in one fullscreen pass. Frames with an inactive filter lane render directly to the output.

## Native reference

Web uses Android's explicit SDR, gamma-encoded math. Core defines brightness, contrast, saturation, exposure, highlights, shadows, temperature, tint, sharpen, fade and vignette. Clips carry presets and LUTs, and overlays carry chroma and masks.

| Effect | Web behavior and native differences |
| --- | --- |
| Presets | Android luma and sepia matrices, channel scales, and Media3 contrast for Vivid and Fade. iOS uses Core Image Photo Effect Mono and Sepia Tone, runs presets in its working color space, and uses different Vivid and Fade contrast values plus a Fade brightness lift. [Media3 Contrast source](https://github.com/androidx/media/blob/1.11.1/libraries/effect/src/main/java/androidx/media3/effect/Contrast.java) |
| Adjustments | Both engines define the same gamma-encoded adjustment matrix, with exposure (2^value gain) and fade (black lift) folded into it. Shadows and highlights shift the colour by a luma-weighted lift after the matrix; sharpen is an unsharp mask on four neighbours one pixel apart per 720 pixels of the shorter side, before the grade. Web also uses Android's signed vignette ramp from 40% to 100% of the half diagonal. Core Image evaluates its vignette after clip placement. |
| LUT | The shared parser validates the cube. Web uploads red-fastest (R,G,B) coordinates as one 8-bit 3D texture per URI and source on the GPU device. Android also rounds each texel to 8 bits and interpolates from a flattened texture. Both native engines resample size 65 to 33. iOS stores cube values as Float32. The web skips an unreadable LUT as the native engines do. |
| Chroma | Web uses Android's continuous CbCr distance, power-1.5 alpha and despill ramps. iOS samples a premultiplied 32³ approximation. |
| Masks | Both native engines use the same signed distances for circle, rectangle, heart and star. Web evaluates them per fragment with the Android feather formula and minimum one-pixel edge. iOS additionally caps its intermediate greyscale mask at 1,024 pixels per side. |

The compositor evaluates each look in upright source coordinates, using straight alpha for the grade and premultiplied alpha for composition. Both transition inputs receive their own look before the transition blends them. An overlay's adjustment, chroma key and mask run before opacity and the overlay blend mode. This follows Android's source-space grade, including the source of the background blur. iOS applies the main-clip preset before framing and its remaining look after placement. Both native engines apply the timeline filter lane to the composited clip and overlays.

## 1080p results

Headless Chrome 158.0.8127.107, ANGLE Vulkan, Intel Core Ultra 7 255U with integrated Arrow Lake-U graphics, CachyOS Linux 7.3.4. The browser reported a non-fallback Intel Xe adapter. Each case warmed 16 frames and timed 64 frames at 1920×1080. GPU timing comes from timestamp queries around the layer render pass. Queue timing measures submission through completion, averaged across the batch.

| Workload | GPU p50 (ms) | GPU p95 (ms) | Mean queue time per frame (ms) |
| --- | ---: | ---: | ---: |
| Neutral layer | 0.352 | 0.366 | 0.662 |
| Preset | 0.305 | 0.307 | 0.409 |
| Preset, brightness and contrast | 0.268 | 0.269 | 0.363 |
| Preset, brightness, contrast and LUT | 0.356 | 0.364 | 0.430 |
| Chroma and feathered star mask | 0.342 | 0.347 | 0.433 |
| Graded clip and full-size keyed, masked overlay | 0.535 | 0.604 | 0.658 |
| Graded clip, overlay and filter-lane pass | | | 0.733 |

The two-layer draw used 0.604 ms at p95 against 16.67 ms per frame at 60 Hz. The fixture isolates GPU composition using resident synthetic inputs. Decoder work, presentation, sustained playback and the reference low-end laptop remain outside this measurement.

A headed run of the goldens and benchmark after the SDR correction passed on Chrome 158.0.8127.107 with a hardware Intel Xe adapter. The preset, adjustments and LUT case took 0.393 ms at p95. The two-layer draw took 0.729 ms at p95, and the two layers plus the filter lane averaged 0.934 ms per frame of queue time.

## Reproduce

From `packages/web-engine`, with workspace dependencies and Chromium installed:

```sh
TRIMO_CHROMIUM_PATH=/path/to/chrome TRIMO_LOOK_HEADED=1 TRIMO_LOOK_GPU=1 TRIMO_LOOK_BENCH=1 bun test src/look/gpu.test.ts
```

Omit `TRIMO_LOOK_BENCH` to run only the fixed-frame comparisons. They require a hardware adapter and allow two 8-bit channel levels of error. They cover image and video sampling, all six presets, the preset clamp, LUT interpolation and replacement, the four mask shapes, vignette, chroma alpha, timed filter overlap and still-image preview and export.
