# 1. Platform codecs only

## Decision

Trimo decodes and encodes with the operating system: AVFoundation/VideoToolbox on iOS and MediaCodec through AndroidX Media3 on Android. We don't bundle FFmpeg or any software encoder (x264, x265, libvpx).

## Why

- Hardware decoding is the only way to scrub 4K smoothly on a phone.
- The OS vendor already licenses H.264/HEVC/AAC patents for its codecs; shipping our own encoder would put that burden on an open-source project and its forks.
- FFmpeg built with `--enable-gpl` or `--enable-nonfree` would constrain Trimo's license.
- Decoding untrusted media is the largest attack surface of an editor; the OS decoders get security updates without an app release.

## Consequences

- Formats the OS can't decode (some MKV/VP9/ProRes cases) aren't supported. If that becomes a real need, the fallback is an LGPL-only FFmpeg build used just for demuxing/decoding, behind a new ADR.
- Export formats are limited to what each platform encodes (H.264, HEVC, AAC).
- An Android encoder may convert RGB to YCbCr with another matrix than the one it was asked for and reports: the Snapdragon 888 one writes BT.601 samples labelled BT.709. `TruthfulColorEncoderFactory` encodes one known frame per output format, measures its samples and, when they don't match the label, asks for the color space the encoder does label correctly. It runs once per format and process, before the first frame, and leaves HDR alone.

External authoring tools may create intermediate assets outside the app; see [External motion renderers](0015-external-motion-renderers.md). This does not change the bundled codec decision.
