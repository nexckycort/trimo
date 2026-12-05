# Android preview: edit to frame, 2026-12-04

Where the time goes between an edit and the paused preview showing it, and what replaying the last frame instead of seeking does to it.

## Device and build

| | |
| --- | --- |
| AVD | `trimo_low_api35`: Android 15 (API 35), x86_64, 2.5 GB |
| Codecs | Emulator's `c2.goldfish.h264.decoder` |
| Build | `assembleRelease`, x86_64 only; before = `main` at `0f25e4f` plus the stage logs |
| Layered project | 17 s, three 720p clips with a transition, an overlay, a filter band and a keyframed text |
| Single-sequence project | One 8 s 720p clip and a text |

## How it was measured

- The engine logs each stage with `adb shell setprop log.tag.TrimoPreviewView DEBUG`: `received`, `parsed`, `accepted` or `rebuild`, `updated`, then `replay` or `seek`, `ready`, `frame`.
- The JavaScript stages came from temporary `console.log` timestamps in the editor store and `preview.tsx`, not kept.
- Before, "frame" is Media3's `onRenderedFirstFrame` after the redraw seek. After, there is no seek, so the frame is the next present time of the preview `SurfaceView` layer in `dumpsys SurfaceFlinger --latency`.
- The edit is an undo or redo of a text move with the text deselected and the player paused, 12 per run.

## Stages of an edit

| Stage | Before | After |
| --- | --- | --- |
| Store commit to React render | ~1 ms | same |
| `toEngineTimeline` + `JSON.stringify` (3.1 KB) | 0–1 ms | same |
| Prop set to native `setTimeline` | 11–32 ms, usually 16 | same |
| Parse, compare and update in place | at most 1 ms | at most 2 ms |
| Redraw to frame | 270–640 ms, median 430 (two seeks) | 20–24 ms layered, 20–24 ms single-sequence (replay) |
| **Commit to frame** | **about 450 ms** | **about 40 ms** |

The timeline JSON is not the cost, so the JS-to-native API and the timeline shape stay as they are. The 120 ms debounce only delays edits that rebuild the composition; it is not in this path.

## What still seeks

- In a layered project (overlays or transitions) only text and timeline-filter edits replay. Those are the composition's own effects, the ones that follow the frame the player keeps. An overlay transform, a look, a clip filter or a framing change there still redraws with a seek, as before.
- Edits that change the media structure rebuild the composition, as before.

## Playback cost of keeping the frame

Present rate of the preview layer over the last 4 s of a 9 s playback of the layered project, three runs each: 59.0, 56.1 and 60.1 frames per second before; 55.6, 56.0 and 54.9 after. Gaps over 50 ms between frames: one in the three runs before, three after. The harness is noisy, so this says the cost is small, not what it is.

## Scrubbing: not improved

Time from a seek to its frame, layered project: 225–560 ms before for the seeks that produced a frame, 83–691 ms after (same code path; the spread is run-to-run). While the finger moves, most seeks are replaced before their frame arrives (21 of 31). In the single-sequence project a seek takes 56–221 ms. The time is inside Media3's seek across its sequence players; the 100 ms budget in [`performance.md`](../performance.md) is not met on this emulator.

## Limits of this run

- An emulator with a software decoder; nothing here was measured on a phone.
- iOS was not touched or measured.
- In the single-sequence project, scrubbing and then playing sometimes logs a Media3 playback error, after which the engine rebuilds the player (a gap of about 1.3 s). It happens before and after this change (4 of 4 scrub-then-play runs before, 2 of 4 after), with a `MediaCodecVideoRenderer` error before and a `NoSuchElementException` in `ExternalTextureManager.removeAllSurfaceTextureFrames` after. Not investigated.
