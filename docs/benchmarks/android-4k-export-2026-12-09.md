# Android 4K export verification — 2026-12-09

## Device and scope

- Xiaomi 11T Pro (2107113SG), Android 14, USB connection.
- Installed Android release build, version 1.19.0.
- Functional verification of a reported black export after selecting 4K and editing clips. These are synthetic projects, not the affected user's project.
- No production engine changes were made for this run.

## Projects

The first two project definitions contain six four-second clips in the order `4K, 4K, 360p, 4K, 4K, 360p`, with a 500 ms dissolve at every cut: 21.5 seconds in total, on a portrait canvas. Sources are H.264 with audio. The 4K color-bar source is generated on the host by the e2e fixture generator; the small source is `trimo-e2e-b.mp4`.

The first project used a landscape 4K file with portrait asset dimensions because the fixture's legacy rotation tag was ignored by the host FFmpeg. Its content was letterboxed; the initial 1080p/4K exports are encoding-path checks, not import/orientation validation. The fixture was corrected before the second project, whose 90-degree display matrix and portrait asset dimensions agree, matching portrait camera media. These two projects reuse two source assets. The second project was also exported after trimming 1.2 seconds from the first clip through the UI, with 4K already selected.

A third project uses six separately named copies of the rotated 4K source: six asset IDs and six files, with identical content. It has the same five dissolves and 21.5-second duration, exercising changes between distinct 4K source URIs without changing resolution at a cut.

## Export results

All exports used H.264 at 30 fps and recommended quality. Dimensions below are coded dimensions; the output's -90-degree rotation makes it portrait when displayed.

| Project/action                                | Selected output | Encoded dimensions | Video duration | Frames | Full-frame black spans ≥200 ms |
| --------------------------------------------- | --------------- | ------------------ | -------------- | ------ | ------------------------------ |
| Mixed clips, portrait canvas                  | 1080p           | 1920×1080          | 21.5 s         | 645    | None                           |
| Same project                                  | 4K              | 3840×2160          | 21.5 s         | 645    | None                           |
| Rotated 4K source                             | 4K              | 3840×2160          | 21.5 s         | 645    | None                           |
| Rotated source, first clip trimmed through UI | 4K              | 3840×2160          | 20.3 s         | 609    | None                           |
| Six distinct rotated 4K source files          | 4K              | 3840×2160          | 21.5 s         | 645    | None                           |

Files were copied from the phone's gallery and inspected with host `ffprobe` and `ffmpeg -vf blackdetect=d=0.2:pix_th=0.05`. The app used platform codecs. No generated media is checked in.

The API 35 emulator's earlier 4K-selection test encoded only 1920×1080, so that result did not demonstrate hardware 4K export. The Xiaomi outputs above do.

## Editing observations

- Selecting 4K did not send a new preview timeline in the native debug log.
- Playback crossed the test project's cuts with image visible. At the end of one playback trial, the pause control remained visible until manually paused; this observation was not diagnosed or fixed in this run.
- After the trim, the native log recorded `received` at 21:08:15.600, `composition set` at 21:08:15.749, and the new `frame`/`applied` at 21:08:16.008: 408 ms from the received timeline to its displayed frame. This is preview latency, not the time for the Skia timeline to reflect the edit.

## Limits and follow-up

The reported black tail was not reproduced, including after a trim with real 4K export selected. The supplied affected export did contain black from 3.4 seconds to its end; this run does not explain or fix that file.

The affected project and source media are still needed to reproduce its exact edits, codecs and effects. No low-end performance-budget pass is claimed: this is a high-end phone, and frame pacing, scrub latency and cold start were not measured here.

The e2e regression flows live in `apps/mobile/e2e/tests/export-black.e2e.ts`. The fixture now uses FFmpeg's explicit `-display_rotation` option: the legacy `rotate` metadata tag did not produce a display matrix with the host's FFmpeg version.
