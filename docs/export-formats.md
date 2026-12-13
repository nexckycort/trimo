# Export formats

The web editor exports video, animated GIF, audio-only (M4A or WAV), subtitle sidecars and an FCPXML timeline. Loudness normalization and a maximum file size apply to the video and audio formats. The pure parts live in `packages/core`, so the mobile app can reuse them (see [What mobile needs next](#what-mobile-needs-next)).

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

## What mobile needs next

The core pieces are shared. The native engines (`apps/mobile/modules/trimo-engine`) and the mobile UI still need:

1. **Settings.** Read and write the new `ExportSettings` fields and `ExportPreference` keys in the mobile export sheet. Mobile reads `audioOnly` today and ignores `format`; map the sheet to `exportKind`.
2. **Loudness.** A pre-pass in Swift and Kotlin that mixes the export range and measures it, then the gain per block while encoding. Port `loudness-meter.ts` and `true-peak.ts` (BS.1770 K-weighting, 400 ms gated blocks, 4× true peak), or run them in JS from the PCM the engine already reads for the waveform. Use `loudnessPlan`/`loudnessGainDb` for the numbers, so the three platforms agree.
3. **Size limit.** Pass `exportSizeBudget(settings, durationUs).videoBitrate` as the encoder bitrate and `.audioBitrate` for AAC. Show `estimateExportBytes` and the `fits` warning in the sheet.
4. **WAV.** `AVAudioFile` on iOS; on Android write the header from `wav.ts` and stream PCM from the mix.
5. **GIF.** On iOS, `CGImageDestination` with `kUTTypeGIF` is enough. Android has no encoder: port `quantize.ts`, `lzw.ts` and `encoder.ts` to Kotlin (the tests in `gif.test.ts` describe the expected output). Use `gifSize`, `gifFrameCount` and `gifCentiseconds` for sizes and delays, and `gifMaxDurationUs` for the limit.
6. **Subtitles and FCPXML.** Call `subtitleCues`, `formatSubtitles` and `toFcpxml` from JS and share the files with the OS share sheet (several files in one share). They need no native code.
7. **Tests.** Run the same golden and decode checks against the native outputs in `apps/mobile/e2e`.
