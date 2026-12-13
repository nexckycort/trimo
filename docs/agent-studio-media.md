# Trimo Agent Studio: analyze media and rough cut

Part of the [Agent Studio guide](agent-studio.md).

## Analyze original media

`analyze_media` reads an original asset in the editor and returns source-relative measurements in integer µs. Pass `assetId` from `get_state`, or run `trimo analyze --asset ID` (the ID can be omitted for a project with one audio/video asset). `kinds` picks any of `levels`, `loudness`, `silences`, `beats` and `shots`, for example `{"assetId":"a","kinds":["silences","loudness"],"wholeAsset":true,"silenceThresholdDbfs":-40,"minSilenceUs":500000}`. On the CLI, `--kinds silences,loudness`.

- The default range is the first 60 seconds. `startUs` and `endUs` pick another range, and `wholeAsset: true` covers the whole file. Shots or a transcript limit a request to five minutes; other kinds can cover up to four hours.
- `levels` reports RMS and sample peak in dBFS.
- `loudness` reports gated `integratedLufs`, `loudnessRangeLu` and an estimated 4× oversampled `truePeakDbtp` ([ITU-R BS.1770](https://www.itu.int/rec/R-REC-BS.1770), [EBU Tech 3342](https://tech.ebu.ch/publications/tech3342)). Unavailable values are `null`.
- `silences` returns `silence`, half-open source ranges where the channel-averaged RMS stays below `silenceThresholdDbfs` (default −45) for at least `minSilenceUs` (default 250,000).
- `beats` returns candidate onsets in `beatsUs`, and `shots` returns sampled cut candidates.
- `transcribe: true` adds timed speech segments and words from the local Whisper model (install it from **Captions** first). `transcript.clips` maps each word to timeline time for every clip that uses the asset, following trims, speed, transitions and reversed clips.

Results are cached within the tab for the same asset, range and parameters.

## Rough cut

Two edits make a first cut from analysis. Both are `apply_edits` operations, with a granular tool of the same name, and each applies as one undo step.

`remove_silences` cuts silent source ranges out of clips and closes the gaps, so the main track stays magnetic:

```json
{
  "op": "remove_silences",
  "assetId": "a",
  "silences": [{ "startUs": 1000000, "endUs": 3000000 }],
  "paddingUs": 100000,
  "clipIds": ["clip-1"]
}
```

- `silences` are source-relative ranges: pass the `silence` ranges `analyze_media` returns (`kinds: ["silences"]`, `wholeAsset: true`; tune `silenceThresholdDbfs` and `minSilenceUs` there).
- `paddingUs` (default 100,000) is kept on each side of the speech around a gap. Gaps are not padded where they touch the edge of a clip. Ranges shorter than 50 ms after padding are ignored, and so is a piece of clip left shorter than 100 ms.
- `clipIds` limits the cut to those main-track clips. Omit it to cut every clip of `assetId`. Speed and reversed clips map the source range onto the timeline.
- Each gap splits the clip. The first piece keeps the clip ID and its fade-in and entrance animation. The last piece keeps its fade-out, exit animation and transition. New piece IDs appear in `created`.
- Captions, texts, filter segments, markers, overlays and audio clips after a gap move earlier by the time removed, so captions stay in sync. A caption or filter that spans a gap shrinks by it, and one entirely inside a gap is deleted. Overlays and audio clips keep their length and only move their start. Markers inside a gap are dropped.
- Unknown `clipIds` or `assetId` are rejected with `not_found`. A clip made only of silence is left alone.

`snap_cuts_to_beat` moves each main-track cut onto the nearest timeline marker, such as the beats saved with `set_markers`:

```json
{ "op": "snap_cuts_to_beat", "toleranceUs": 200000 }
```

- A cut moves when a marker lies within `toleranceUs` (default 200,000) and both neighboring clips have enough source to roll into. The previous clip's end and the next clip's start move together, so no later clip, caption or overlay shifts and the project length is unchanged.
- Cuts that carry a transition are left as they are, and a marker snaps at most one cut. The operation is unchanged when nothing moves.

The web and mobile editors offer both as Silences and Snap cuts in the clip tools. Silences listens to the clip's source once, then previews the count and time removed ("Removes 7 silences, 12.4 s") as the threshold, minimum length and padding change.
