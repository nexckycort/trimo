# Android preview edits and seeks, 2026-12-04

Before/after for two changes to the Android preview: seeking a layered project (overlays or transitions) without rebuilding its player, and applying an edit that keeps the media structure to the composition that is already playing.

## Device and build

| | |
| --- | --- |
| AVD | `trimo_api36_4gb`: Android 16 (API 36), x86_64, 4 GB |
| Codecs | Emulator's `c2.goldfish.h264.decoder` |
| Build | `assembleRelease`, x86_64 only; before = `main` at `392698b` |
| Project | 21 s, three 720p clips with a transition (layered: three sequence players), two texts |

## How it was measured

From Media3's own `CompositionPlayer` log lines: the time from the engine's first reaction to an action (`BUFFERING` on a rebuild, the `SEEK` discontinuity otherwise) to the next `READY`. Before, that reaction starts 120 ms after the edit (the rebuild debounce), which the numbers below don't include.

## Results

| Action | Before | After |
| --- | --- | --- |
| Undo/redo of a text style, paused | 2.9–3.5 s, player released and recreated (black preview meanwhile) | 1.0–1.8 s (six runs: 1.82, 1.12, 1.03, 1.61, 1.30, 1.20), same player, previous frame stays up |
| Scrub settle after the last seek | 2.9–3.5 s (one rebuild when the scrub ends, none while scrubbing) | 0.36 s within a clip, 1.26 s into another clip; frames also update while scrubbing |
| Seek back in a layered project | Stalled without the rebuild | Works |
| Replay from the end, layered | Rebuild | Plain seek to 0 |

A later run of the before build, with the host under memory pressure, took 5.5–11 s for the same actions; the after build could not be re-run in those conditions, so compare only the first row set, taken minutes apart on an idle host.

## Limits of this run

- An emulator with a software decoder: the absolute numbers are not a phone's, and the 100 ms scrubbing budget in [`performance.md`](../performance.md) is still not met here. Most of what remains is Media3 re-preparing the sequence that sits in a gap; it needs a look on a real device.
- No `gfxinfo` comparison: the only capture was the before build under host memory pressure (82 frames, all janky), which says nothing about either build.
- Single-sequence projects (no overlay or transition) were compiled and reasoned about, not measured.
- One playback stall was seen after a paused edit made inside a transition (the player stopped advancing at 9.5 s); it did not reproduce in five more attempts and a scrub recovers it.
