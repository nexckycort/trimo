# Export formats

The web editor exports video, animated GIF, audio-only (M4A or WAV), subtitle sidecars and an FCPXML timeline. Loudness normalization and a maximum file size apply to the video and audio formats. The pure parts live in `packages/core`, so the mobile app can reuse them (the mobile app reuses them, see [Mobile](#mobile)).

Everything uses platform codecs ([ADR 1](adr/0001-platform-codecs.md), [ADR 7](adr/0007-web-engine.md)). The GIF writer, the WAV writer and the FCPXML writer are plain TypeScript.

## Settings

`ExportSettings` (`packages/core/src/export.ts`) gained these fields. All are optional in `ExportPreference`, so saved preferences keep loading.

| Field            | Values                                     | Notes                                                                                                                           |
| ---------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| `format`         | `video`, `gif`, `fcpxml`                   | `audioOnly: true` still means audio and wins over `format`. `exportKind(settings)` returns `audio`, `gif`, `fcpxml` or `video`. |
| `audioContainer` | `m4a`, `wav`                               | Only for audio-only exports.                                                                                                    |
| `loudness`       | `off`, `streaming`, `podcast`, `broadcast` | −14, −16 and −23 LUFS. Video and audio.                                                                                         |
| `sizeLimitBytes` | number or `null`                           | Video only. 0.25 MB to 4096 MB.                                                                                                 |
| `subtitles`      | list of `srt`, `vtt`                       | Video and audio. Ignored when the project has no captions.                                                                      |
| `gif`            | `{ width, fps }`                           | Widths 320, 480, 640; 10, 15 or 20 fps.                                                                                         |

`ExportOptions`, the object sent to the engine, gained optional `audioContainer`, `loudness` and `gif`. `toExportRequest` only emits them when relevant, so the video request is unchanged. `ENGINE_SCHEMA_VERSION` did not change: the timeline shape is the same.

## Loudness normalization

1. The mixer renders the export range once, with the same offline mixer the export uses, and measures it (`packages/web-audio/src/normalize.ts`). The mixer's soft limiter runs before this, so the measurement is of what would be encoded.
2. The meter is the EBU R128 / BS.1770 code in `packages/core/src/loudness-meter.ts` (moved from `@trimo/agent`, which re-exports it). There is one implementation: the agent's `analyze_media`, the web exporter and the MCP report all use it.
3. `loudnessGainDb` returns `min(target − integrated, ceiling − truePeak)`. The ceiling is −1 dBTP. A silent mix (no gated block) gets no gain.
4. The export mixes again and multiplies each block by the gain before encoding. A loud mix is only turned down or up by a constant gain: there is no compressor or limiter after it.
5. The result reports the loudness before and after (`afterGain`). When the ceiling stops the gain, the integrated loudness lands below the target.

### Mix check

The web editor checks up to 30 minutes of the timeline in a worker using the
same 48 kHz offline mixer and loudness meter as export, before normalization.
The timeline duration and scheduled audio spans identify the mix. Visual edits
keep the result, while changes to that schedule cancel a scan or invalidate a reading.
Starting a scan pauses playback. Playing again or starting an export cancels it.
The soft limiter can make peaks look alike, so the panel ranks each second by
its loudest 400 ms window in LUFS and seeks to the start of that window.

## Size limit

`sizeBudget` (`packages/core/src/export-size.ts`) turns a limit into a video bitrate:

- Usable bytes are `limit × 0.95` minus the container overhead (16 KiB plus 28 bytes per sample for video and audio).
- The audio bitrate is kept, unless it would take more than 30% of the budget; then it drops to 64 kbps.
- The video bitrate is what remains, never below 250 kbps. When the limit is too small for that, `fits` is `false`, the dialog says what the smallest size is (`minimumSizeBytes`) and the export still runs at the minimum bitrate.
- Hardware encoders overshoot or undershoot their target bitrate. In the web e2e a 1.5 MB limit gave 0.97 MB.

`estimateExportBytes` shows the estimate in the dialog for every format: bitrate times duration for video (limited by the budget), pixels times frames for GIF, exact bytes for WAV and a per-item estimate for FCPXML.

## GIF

`packages/web-engine/src/export/gif/` runs in the export worker.

- The compositor renders the frames at the GIF width and frame rate. Frames are converted from I420 to RGBA (BT.709 limited range) and quantized.
- Palette: two passes. The first builds a histogram of 15-bit colors over every frame. Median cut turns it into one global 255-color palette; index 255 is transparent. No dithering.
- Frames are diffed against the previous frame: only the changed bounding box is written, unchanged pixels are transparent, disposal is "do not dispose".
- LZW with a hash table. NETSCAPE loop count 0 (forever). Delays are in centiseconds and `gifCentiseconds` distributes the rounding so the total duration is exact.
- A pixel-frame cap of 64 million (`gifMaxDurationUs`) bounds memory and time. The dialog blocks longer projects and the worker rejects them before encoding.
- The tests decode the output with an independent decoder (`gif.test-support.ts`), and the e2e flow decodes it with Chrome's `ImageDecoder`.

## WAV

16-bit PCM, stereo, 48 kHz, written from the offline mix with the loudness gain applied. Header and interleaving are in `packages/web-engine/src/export/wav.ts`.

## Subtitles

`subtitleCues(project, range?)` collects the caption texts (`group: 'captions'`) in time order, shifted to the exported range. `formatSubtitles(cues, 'srt' | 'vtt')` writes the files. The sidecar uses the base name of the export (`Name.srt`, `Name.vtt`). In the browser, sidecars are saved into a chosen folder (`showDirectoryPicker`) or, without it, as several downloads. The agent receives them inline (`sidecars`) and the MCP tool writes them next to `outputPath`.

## FCPXML

`toFcpxml(timeline, { name, mediaName, mediaFolder })` in `packages/core/src/fcpxml.ts` is a pure function of the engine timeline. It writes FCPXML 1.9, which Final Cut Pro and DaVinci Resolve import. Unit tests cover the structure and a golden file (`packages/core/fixtures/fcpxml/sample.fcpxml`; regenerate with `UPDATE_FIXTURES=1 bun test src/fcpxml.test.ts`).

What is kept: clips with their trims and speed, the order and gaps of the main track, transitions, overlays (as connected clips on lanes), titles (as Basic Title), audio clips (as connected audio), and volume and opacity.

What is lost:

- Every transition becomes a Cross Dissolve centered on the cut, whatever its type.
- Titles keep text, font, size, color and alignment. Stroke, shadow, background, animations and per-word colors are dropped.
- No keyframes, transform position/scale/rotation, crop, effects, filters, LUTs, fades, chroma key, masks, cutouts, stabilization, markers or canvas background.
- Retimed clips use a linear `timeMap`. This has not been checked in Final Cut Pro. Connected items on a retimed parent can be offset.
- All times are snapped to the project frame rate.
- Media is not included. Each asset points to `Media/<file name>`, and the editor asks the user to relink.
- The spine is padded with a gap to the project length, because audio or overlays can end after the main track.

## Agent

`export_video` and `render_range` accept `format` (`video`, `gif`, `audio`, `fcpxml`), `audioContainer`, `loudness`, `maxSizeMb`, `subtitles` (`srt`, `vtt`, `both`), `gifWidth` and `gifFps`, besides the existing options. `audioOnly` still works. `fcpxml` cannot be combined with a range, and `subtitles` needs captions in the project.

After rendering, the editor measures the file and the tool reports `path`, `bytes`, `container`, `durationSeconds`, `resolution`, `loudness` (`integratedLufs`, `truePeakDbtp` and the gain applied), `maxSize` (`megabytes`, `met`), the settings used and the `subtitles` paths. If the extension of `outputPath` does not match the container, the result carries a `note`.

## Mobile

The mobile export screen offers the same formats as the web (`apps/mobile/src/export`). Resolution, frame rate and quality show first; codec, size limit, loudness and subtitles are under Advanced settings. The Trimo watermark and ending are app preferences, set in Settings (`apps/mobile/src/settings/branding-section.tsx`) and stored with the other export preferences. The math stays in `packages/core`; the native engines only measure, apply a constant gain, encode and write files.

- **Settings.** The sheet reads and writes `ExportSettings` and the `ExportPreference` keys. `toNativeOptions` turns the `ExportRequest` into the encoder options (bitrates from `exportSizeBudget`, GIF delays from `gifFrameCount` and `gifCentiseconds`), so native code never repeats that math.
- **Loudness.** `TrimoEngine.measureLoudness` renders the export range to 48 kHz stereo PCM and reads it with a port of `loudness-meter.ts` and `true-peak.ts` (`LoudnessMeter.swift`, `LoudnessMeter.kt`). JS turns the reading into a gain with `loudnessGainDb` and passes `gainDb` to `exportVideo`, which applies it as a constant gain before the audio encoder. The ceiling is checked on the mix, not on the AAC output.
- **Size limit.** `videoBitrate` and `audioBitrate` from the budget go to the encoders.
- **Audio only.** Works with any clip speed. Reversed clips have no sound on mobile, and like videos recorded without an audio track they leave a silent gap. Android probes the files first, because Transformer fails on an audio-only item without audio. A project with no sound at all is rejected.
- **WAV.** 16-bit stereo 48 kHz. iOS writes it with `AVAssetWriter` (`.wav`, linear PCM). Android cannot write WAV with Transformer, so a composition-level audio processor taps the mix and `WavSink` writes the file.
- **GIF.** iOS reads frames with `AVAssetImageGenerator` and writes them with `CGImageDestination`. Android renders an intermediate MP4 at the GIF size and frame rate, reads the frames with `MediaMetadataRetriever` and encodes them with `GifEncoder`, a port of the TypeScript quantizer and LZW writer that runs off the main thread. Both save to the gallery.
- **Subtitles and FCPXML.** Built in JS (`subtitleCues`, `formatSubtitles`, `toFcpxml`) and shared with `expo-sharing`. Subtitles are shared as SRT or WebVTT from their own button, without exporting the video. FCPXML never starts the engine.

### Parity fixtures

`apps/mobile/modules/trimo-engine/fixtures/` holds the expected results the native ports are checked against:

- `loudness-parity.txt` is generated from the core meter by `loudness-parity.test.ts`. `LoudnessMeterTest.kt` reads it, and the Swift port follows the same code.
- `gif-parity.txt` is generated from the TypeScript GIF encoder by `packages/web-engine/src/export/gif/gif-parity.test.ts` (length and SHA-256). `GifEncoderTest.kt` must produce the same bytes.

Regenerate both with `UPDATE_FIXTURES=1 bun test` in the project that owns the test, after changing the TypeScript algorithm.

### Not covered yet

Swift has no unit tests in the module, so the iOS meter is checked only by reading it against the TypeScript. `apps/mobile/e2e/tests/export-formats.e2e.ts` covers GIF, WAV with loudness, size limit, subtitles and FCPXML on Android. It does not decode the files, so it cannot say how loud a file is or whether a GIF is well formed.
