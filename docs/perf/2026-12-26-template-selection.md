# Template selection and opening, 26 December 2026

## Core work

Run `bun scripts/bench/editor-selection.ts` on each implementation. The
fixture replaces the last video with a different file of equal duration.
It checks the ID, final slot end plus project duration, selected indices,
and the exact list of files that can be discarded. The baseline used the
same bulk-fill changes as the candidate. It lacked duration and slot
memoization and used a nested scan to identify discarded picks.

Host measurements use Bun 1.5.0. Each cell gives the median of five process
medians in milliseconds, baseline then candidate. Processes alternated
order. The fresh replacement case builds a different project object per
iteration, with 105 warmups then 30 samples. The other cases use five
warmups then 30 samples. A duration pair reads main duration and project
end. The repeated cases reuse one immutable project.

| Clips | Replace + layout | 100 duration pairs | 100 slot lookups | Identify discarded picks |
| ---: | ---: | ---: | ---: | ---: |
| 10 | 0.0038 / 0.0026 | 0.053 / 0.016 | 0.036 / 0.0026 | 0.0033 / 0.0013 |
| 100 | 0.011 / 0.0084 | 0.127 / 0.0093 | 0.186 / 0.0015 | 0.024 / 0.0079 |
| 500 | 0.053 / 0.057 | 0.280 / 0.0079 | 1.222 / 0.0008 | 0.235 / 0.031 |
| 1000 | 0.103 / 0.103 | 0.515 / 0.0077 | 2.511 / 0.0009 | 0.897 / 0.040 |

With only five warmups the 1000-clip replacement was slower in two series
(0.119 to 0.180 ms and 0.118 to 0.218 ms). Separate runs with longer
warmup showed no consistent change for that operation. These numbers
measure host computation only. Actual file deletion, thumbnail extraction
and Android preview rendering are outside this benchmark. The slot cache
uses weak keys. Projects still reachable through undo history can retain
their slot lists.

## Android gallery test

Run `bun run e2e:android tests/templates.e2e.ts` from apps/mobile/e2e on
a dedicated release test installation. This test resets that installation.
It selects two clips, saves a template, fills it, selects slot two at four
seconds, replaces it with a photo, undoes, closes, reopens and redoes.

The Xiaomi 11T Pro runs used Android 14, ARM64, a separate test application
ID and a dedicated gallery fixture folder. Both APKs included the core
changes. The second also reused the decoded source template for the new
project, skipped the new project's empty history read, computed cover
metadata on demand and instrumented navigation. Reopening still uses disk.

For each run, pair the Next button's Fabric topTouchEnd with the next
trimo:timeline start and finish in the same process. Measure the project
card tap the same way on reopen. The first interval includes saving the new
project on Next. The second includes native preparation through timeline
acknowledgement. Neither measures physical display latency.

| Run in execution order | Next to native (ms) | Next to acknowledgement (ms) | Reopen to native (ms) | Reopen to acknowledgement (ms) |
| --- | ---: | ---: | ---: | ---: |
| ae39f4c8 1 | 100.3 | 464.7 | 81.8 | 298.5 |
| ae39f4c8 2 | 80.1 | 465.9 | 71.1 | 311.4 |
| c28d2c38 1 | 61.3 | 484.0 | 93.9 | 335.6 |
| c28d2c38 2 | 76.0 | 515.4 | 92.6 | 345.3 |
| c28d2c38 3 | 77.3 | 488.1 | 93.8 | 358.7 |
| ae39f4c8 3 | 111.2 | 524.3 | 90.9 | 323.8 |

All six runs passed. Median Next to native fell from 100.3 to 76.0 ms.
Median Next to acknowledgement increased from 465.9 to 488.1 ms, and
reopening increased from 311.4 to 345.3 ms. The last reference run also
slowed down. This sample does not establish an end-to-end improvement.

All six traces contained three composition builds within two seconds of
Next. The two proxy completions each triggered a rebuild. The first
candidate trace started these builds 120, 791 and 1423 ms after Next.
This overlaps the second slot selection. The multiple proxy publications
remain a performance problem separate from the template read.

## Preparing short picks on Android

Run both gallery flows on the isolated test installation. Capture an
application atrace for each run of `templates.e2e.ts`, keeping Fabric
topTouchEnd and trimo markers. Analyze complete runs with
`bun scripts/bench/template-preview.ts path/to/*-gallery.trace`.
The parser checks the gesture count and navigation order of this exact
flow. It expects two sequential template transcodes and paired timeline
sections in the two seconds after Next. A proxy may start before Next.
The separate `template-discard.e2e.ts` flow exercises cancelling the
selection, reopening, replacing the first clip with a photo, then
selecting the second slot.

The optimization starts after the fill screen mounts and checks the
picks against the slots. The first video is eligible up to ten seconds.
The second shares that limit. A long or unknown first video skips
preparation. This bounds speculative source duration per selection.
Transcodes use the existing serial proxy queue. A queued pick can
be withdrawn before it starts. When a running pick is discarded, file
deletion waits for its job to settle. Closing the process before cleanup
can still leave unused files. No changes to export or iOS scheduling.

The one-pick trial (3c2fdac8) produced two builds in both runs and
acknowledged its last timeline at 1206 and 1273 ms. The first two-pick
trial (709b572f) took 898 and 1031 ms. The final version also withdraws
a queued second job if replacing the first video makes the pair too
long. The second source file remains available to the editor.

| ARM64 build | Builds | Both transcodes finished (ms) | First acknowledgement (ms) | Last acknowledgement (ms) | Tap slot two (ms) |
| --- | ---: | ---: | ---: | ---: | ---: |
| c28d2c38 1 | 3 | 1263 | 502 | 1754 | 961 |
| c28d2c38 2 | 3 | 1231 | 493 | 1647 | 991 |
| c28d2c38 3 | 3 | 1351 | 510 | 1934 | 1018 |
| 26d7ccc2 1 | 2 | 312 | 657 | 657 | 981 |
| 26d7ccc2 2 | 2 | 471 | 497 | 901 | 979 |
| 26d7ccc2 3 | 2 | 523 | 489 | 931 | 1010 |

All times start at Next. Intermediate APKs ran between reference runs.
The final three runs followed the third reference run. The two four-second
picks began transcoding before Next in all final runs. In the first, two
builds shared one timeline trace interval. The slowest first acknowledgement
rose from 510 to 657 ms even though its median was nearly unchanged.
The median last acknowledgement fell from 1754 to 901 ms. It preceded
the tap on slot two in all three final runs and followed it in all three
reference runs. This moves work into the selection screen. The data does
not establish a shorter total import time, the cost to the cover image,
or performance on a low-end device.

All six comparison runs passed selection, replacement, undo, reopen and
redo. The final build passed the discard and reuse flow. Unit tests check
which files the cleanup callback receives. The gallery flow checks UI
behavior and does not inspect the app's private storage.
