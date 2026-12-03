# 4. Person cutouts use precomputed mattes

## Decision

Removing an overlay's background ("Cutout") segments people once, in a background job, into a **matte**: a grayscale H.264 video (luma = coverage) at most 360 px on its long side, with the source's frame timing, a key frame every 8 frames and no B-frames. Photos get a grayscale PNG. The matte is a derived asset (`Overlay.cutout.matteAssetId`, cached at `<documents>/media/matte-<assetId>-<inUs>-<outUs>.mp4`), shared between projects and pruned with the project's other unused assets. Preview and export multiply the overlay's alpha by the matte on the GPU, softened by `Overlay.cutoutFeather`.

- **Segmentation**: iOS uses Vision `VNGeneratePersonSegmentationRequest` (`.balanced` for video, `.accurate` for photos). Android uses ML Kit Selfie Segmentation (`com.google.mlkit:segmentation-selfie`, bundled model) inside a Media3 `Transformer` export: a `ByteBufferGlEffect` reads each frame back, ML Kit segments it, and the mask is drawn as the output frame, which the platform encoder writes. Jobs read the proxy when it exists, run one at a time at low priority and can be cancelled.
- **Compositing on iOS**: the matte is one more video track in the `AVMutableComposition`, and the overlay layer applies it with `CIBlendWithMask` before its look.
- **Compositing on Android**: the overlay's existing look shader samples the matte as a second texture. A `MatteSource` decodes the matte on its own thread with the platform software AVC decoder (`ByteBuffer` output, luma plane copied into a reused buffer) and the shader program uploads the frame for each presentation time as a `GL_LUMINANCE` texture.

## Why

- Segmenting in real time would cost 20–60 ms per frame on a low-end phone, far over the playback budget. A 360 px matte decodes in about a millisecond.
- Media3 1.11.1 has no way to combine two inputs except `DefaultVideoCompositor`, which only alpha-blends (`DefaultCompositorGlProgram` uses `GL_SRC_ALPHA, GL_ONE_MINUS_SRC_ALPHA`), and `MultipleInputVideoGraph` hard-codes it. So the matte can't be another input sequence that masks the overlay.
- Pre-compositing the overlay into a video with alpha would need an alpha-capable codec, which Android's platform encoders don't offer (ADR 1), and would re-encode the overlay's colour at preview quality, so export would lose quality.
- Per-item effects see composition time on both paths (`SequenceRenderersFactory` sets `setBufferTimestampAdjustmentUs(offsetToCompositionTimeUs)` for playback, and `VideoEncoderGraphInput` adds the item offset for export), so the shader maps composition time to matte time with a fixed shift.
- The software decoder keeps the matte off the hardware decoders that the overlays and the main track already need, and its `ByteBuffer` output doesn't need a second GL context.
- H.264 mattes are platform codecs on both systems, so a project exported as a `.trimo` file opens with its cutouts on either platform. Mattes are written upright with no rotation (`setPortraitEncodingEnabled(true)` on Android).

## Consequences

- ML Kit adds about 4.5 MB to the Android download. It runs on the device with no network, and it's free but closed source under the ML Kit terms. That's acceptable under ADR 1, which is about codecs. If a fully open stack becomes a requirement, MediaPipe's Apache-licensed image segmenter is the replacement, at a larger native size.
- A matte covers the overlay's range when it was made. While a cutout is on, trimming can't go past that range, the same rule as reversed clips. Overlays longer than 60 s must be trimmed before a cutout.
- Each cut-out video overlay adds one software decoder thread and a small texture upload per frame on Android, and one more track to the composition on iOS.
