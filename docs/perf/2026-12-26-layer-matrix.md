# Android preview rebuilds with layers, 26 December 2026

On the Xiaomi 11T Pro (2107113SG, Android 14) each ARM64 release used a
separate test application ID. Cold timing runs started with a clean install.
Five four-second clips and two text items stayed fixed. Cuts adds four
dissolves, overlay adds video starting at one second, both combines them.
Plain has neither. The original matrix was derived from the layered benchmark
archive. The generator recreates the four cases from the source media.

## Reproduction

From the repository root, generate the projects and use the Android E2E runner
on a dedicated test installation. Select a single scenario with
`--grep bench-both` and reset only the test installation between timing runs.
Use the same media in both builds.

```sh
bun scripts/bench/make-project.ts --layers
cd apps/mobile/e2e
TRIMO_LAYER_MATRIX=1 bun run e2e:android tests/layer-matrix.e2e.ts
TRIMO_LAYER_MATRIX=1 TRIMO_QUICK_RELEASE=1 bun run e2e:android tests/layer-matrix.e2e.ts
```

Drag forward 1.5 s, forward 2.5 s and back 2.5 s. Check for a change in
mean absolute RGB difference above 0.005, then the same displayed timecode
and a difference below 0.02 on return. The returned image must also be
closer to the first image than to the second. The combined test then
plays through five seconds, pauses and checks for a changed image.
This detects a frozen preview and
large return errors. A timecode rounded to seconds cannot prove frame accuracy.

Capture Android atrace for the application during each run. Pair asynchronous
trimo sections by name and cookie. The first timeline runs from receipt in
the native view to acknowledgement. The second covers the update after the
first proxy. Seek includes intermediate requests. The usual gesture holds
for 400 ms before release, so use the 50 ms gesture for scrub-settle.
These markers exclude physical display latency. They cannot establish
the project's interactive opening time or certify the low-end budgets.

## Scheduling

In the reference run the second transcode overlapped the first proxy
update by 733 ms with dissolves, 1015 ms with overlay and 948 ms with both.
In an intermediate build that deferred work only after receiving the new
timeline, the second transcode started 7 ms before the overlay update.
The update still took 1419 ms. An experimental build paused the next proxy job
before publishing the first validated proxy on a layered project. The
pause ends on preview acknowledgement or after 1500 ms. User actions
remain eligible. The plain case keeps its existing queue policy.

The composition can be prepared on the engine executor once the dimensions
are available and while PixelCopy holds the previous frame. An obsolete
queued build is skipped. A build already executing can still delay the next
one. The old player's callbacks cannot acknowledge the pending build during
capture. Initial transcode admission remains a separate issue. In one quick
reference overlay run it preceded native timeline receipt by 26 ms.

## Rejected queue pause experiment

Reference 55bbad0b and candidate a196451a. One fresh installation per cell
with the 400 ms hold. Times are milliseconds, reference → candidate.

| Project | First acknowledgement | First proxy update | Median seek | Maximum seek |
| --- | ---: | ---: | ---: | ---: |
| Plain | 528.5 → 564.6 | 389.3 → 426.7 | 66.5 → 65.6 | 101.6 → 108.2 |
| Dissolves | 619.0 → 639.0 | 754.6 → 723.7 | 119.4 → 93.5 | 173.6 → 215.1 |
| Overlay | 638.5 → 559.4 | 1352.6 → 744.6 | 177.9 → 150.1 | 242.7 → 228.9 |
| Both | 647.7 → 637.4 | 1047.8 → 1336.6 | 168.1 → 150.9 | 249.3 → 229.9 |

One additional reference run measured 588.8 ms to first acknowledgement
for plain and 635.4 ms for both, with first proxy updates at 399.3 and
880.8 ms. The candidate eliminated the overlap with the second transcode
in all three layered cases. For both, the first update waited 909 ms
before composition began. Four seeks completed in that interval and
composition started 1.4 ms after release. Keeping the current player
during a drag makes this interval sensitive to gesture timing.

All four candidate runs returned the same timecode and identical sampled
RGB values. The generated matrix passed four further quick-release E2E
checks in a shared installation. Separate gallery tests passed for split,
fade and playback to the end, and template reuse, replacement and undo.
These functional tests do not measure editing latency.

## Snap lookup on the development host

Run `bun scripts/bench/timeline-snap.ts` from the root. The median of
15 timed batches of 1200 lookups, alternating order after six warmups,
was 2.985 → 0.149 ms at 1000 clips and 25.421 → 0.115 ms at 10000 clips.
Each result was checked against the original linear scan. These are Bun
timings for one function. They cannot predict phone frame rates.

## Quick release with both layer types

Four clean installations each for reference and the queue pause. Two
reference runs preceded two candidate runs. The remaining runs followed
reference, candidate, candidate, reference. Each run contained three
releases. Median settle went from 104.7 to 167.3 ms with only 1 of 12
releases within 100 ms versus 6 of 12 on the reference. Median first
proxy update improved from 920 to 849 ms but median seek worsened from
188.0 to 206.1 ms. This was enough to reject the queue pause.

Publishing all layered proxies in one batch also failed. In the first
combined quick run the player acknowledged just one replacement after
opening, but the return difference was 0.03048 on five samples over the
ten-second assertion window. The threshold stayed at 0.02. This strategy
was removed before testing the retained release. Both project types keep
the existing first-video publication rule.

The cache still assumes original media are immutable for each asset ID.
Gallery imports allocate new UUIDs. Project archives retain asset IDs and
reuse existing media at the destination. Replacing a file in place
while keeping the same ID and duration could leave a stale proxy. The
current disk metadata checks the proxy file, not the original's contents.

## Native preparation with the original publication policy

Both batch variants failed at the same RGB difference. The release below
(93dd072b) contains neither the batch experiment nor the queue pause.
It uses the pending composition builder, protects the PixelCopy handover,
and indexes timeline snapping and detail thumbnails. Short holds only.

| Release and project | Installs | Import | First acknowledgement | Seek (count) | Settle | Max settle | Within 100 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 55bbad0b plain | 1 | 119.4 | 630.7 | 64.7 (19) | 0.0 | 0.1 | 3/3 |
| 93dd072b plain | 2 | 123.1 | 575.4 | 70.4 (33) | 0.0 | 17.3 | 6/6 |
| 93dd072b dissolves | 1 | 156.3 | 635.0 | 118.2 (13) | 50.2 | 140.0 | 2/3 |
| 55bbad0b overlay | 1 | 135.5 | 693.0 | 131.1 (11) | 100.1 | 140.3 | 1/3 |
| 93dd072b overlay | 1 | 147.5 | 619.2 | 172.1 (9) | 148.0 | 229.3 | 1/3 |
| 55bbad0b both | 4 | 129.1 | 677.1 | 188.0 (40) | 104.7 | 504.8 | 6/12 |
| 93dd072b both | 4 | 142.3 | 656.1 | 202.7 (37) | 181.1 | 277.4 | 1/12 |

All times in milliseconds, medians unless specified. Each install contributes
three releases and a variable number of seeks. Values near zero mean the
seek completed before lift. All eight timed runs of 93dd072b restored the
timecode with a maximum sampled difference of 0.00557. The median settle
regressed with layered video. The four reference measurements preceded the
four new ones. The small non-randomized sample does not establish causality.
The 850.9 ms slowest combined opening also merits investigation.

## Final order check

Two additional clean installs per build in reference, candidate, candidate,
reference order gave median settle times of 204.0 and 204.4 ms respectively.
The reference itself slowed substantially. All four return checks passed.
Pooling all six combined quick runs per build gives the following result.

| Metric (ms) | Reference 55bbad0b | Candidate 93dd072b |
| --- | ---: | ---: |
| Median archive import | 137.0 | 154.7 |
| Median first native acknowledgement | 687.2 | 721.6 |
| Median seek | 196.0 | 217.5 |
| Median settle | 121.8 | 188.0 |
| Maximum settle | 504.8 | 277.4 |
| Releases within 100 ms | 8/18 | 1/18 |

The candidate passed the four generated project checks and both gallery
workflows including template replacement and undo. The lower observed
maximum does not establish a speedup. Treat the layered regression as
unresolved before release. Separate the time spent finishing an in-flight
seek from the subsequent final seek and measure actual frame presentation
on the low-end reference device.

## Separating queued seeks and image decoding

Run `bun scripts/bench/scrub-settle.ts path/to/*.trace` on atrace text.
Pending is the interval between release and the first seek issued after
release. A dash means no further seek was issued. Follow-up
runs from that first issue until the settle marker closes. It can include
more than one operation. On b57c009d and later a seek timeout inside this
interval is flagged and excluded from the successful median and budget count. Older builds lack
the marker. Even a successful callback cannot prove a display timestamp.

For the six combined runs of 93dd072b, nine of 18 releases included
another seek. The medians for this subset were 49.7 ms before issue and
155.2 ms after. The two medians need not sum to the overall median.
An experimental extension of Media3's MediaTek AVC flush optimization to
the Qualcomm AVC decoder improved just one six-release median from
180.4 to 169.9 ms. Only one release in six met 100 ms in either build.
The experiment was discarded. No changes to the shipped codec patch.

The generator and E2E matrix now include a fifth scenario, bench-photo.
It replaces the overlay video in the combined fixture with a synthetic
4000 × 3000 JPEG, retaining the dissolves. The release player limits
image decoding to a 2560 px long side, twice the maximum preview size.
The export decoder is unchanged. Strong zoom may expose less detail.

| Xiaomi release with photo | 93dd072b | b57c009d |
| --- | ---: | ---: |
| Median archive import (ms) | 132.5 | 134.7 |
| Median first native acknowledgement (ms) | 699.4 | 622.5 |
| Median seek, 32 each (ms) | 146.4 | 141.0 |
| Median settle (ms) | 101.0 | 51.8 |
| Maximum settle (ms) | 251.6 | 143.4 |
| Releases within 100 ms | 4/9 | 7/9 |

Three clean installations per build, three short-hold releases per
installation. Order was reference twice, candidate twice, reference,
candidate, with other codec tests interleaved. No release had a follow-up
seek in this fixture. No timeout marker was present in the candidate
traces. Cross-build normalized mean absolute RGB differences stayed
below 0.00053 for all three sampled positions. This small sample cannot
establish performance on other devices or a fix for video-only layers.

The five-case visual matrix passed on b57c009d after the timed runs.

## Prioritize the first visible videos

The original ordering in b57c009d follows the asset map. In these
projects the video overlay is the sixth asset but starts at one second.
Release 51910d85 queues the first main video and the earliest distinct
video overlay that overlaps the first clip ahead of the remaining assets.
It publishes the first newly scheduled proxy immediately and can publish
the overlay separately. A cached first video does not consume the first
new publication. Jobs already in the queue retain their order when edits
move clips without changing the asset map. The rule targets project open.
It does not track the playhead during playback.

Waiting for both videos before publishing (6d708c50) failed the return
check on the second combined run. The normalized RGB difference remained
0.03048 for ten seconds. A long overlay could also hold back the main
video for its entire transcode. This variant was discarded.

Each timed Android run installed a clean isolated release, imported the
same archive and used the 50 ms hold. For each layered case the two
releases ran three times each, with the rejected variant interleaved.
All times below are medians in ms except the maxima. Proxy completion is
measured from initial native acknowledgement to the end of the overlay
transcode, identified by serial queue order, sixth versus second. It
excludes probing, adoption and display.

| Xiaomi 11T Pro | Overlay reference | Overlay new | Both reference | Both new |
| --- | ---: | ---: | ---: | ---: |
| Initial native acknowledgement | 686 | 711 | 758 | 748 |
| Overlay transcode complete | 7414 | 1746 | 7454 | 3229 |
| All six transcodes complete | 7414 | 7650 | 7454 | 9188 |
| Individual seek | 183 | 155 | 203 | 187 |
| Settle after release | 155 | 117 | 193 | 131 |
| Maximum settle | 176 | 364 | 296 | 278 |
| Releases within 100 ms | 2/9 | 3/9 | 2/9 | 4/9 |

Across both fixtures 4/18 releases met 100 ms before and 7/18 after.
No settle interval contained a timeout marker. Median settle fell from
163.7 to 124.2 ms. The additional player rebuild when publishing the
overlay can still interfere with the first gesture. On overlay alone the
first gesture median rose from 155 to 269 ms. All return checks passed
for both releases with maximum candidate difference 0.00557. A single
plain control per build had all six releases within 100 ms but median
individual seek increased from 79 to 88 ms. These samples cannot rule
out a regression on simple projects.

After a process restart, importing the same combined project again on
51910d85 reused all proxies. There were zero transcodes and only one
timeline acknowledgement (634 ms). Settle times were 119, 172 and
136 ms. Eliminating background transcoding alone cannot meet the target.

Release 51910d85 also passed the five-case visual matrix, the gallery
split and fade playback check and the template replacement and undo flow.
The physical runs used the isolated application ID and test media folder.
The shared mobile queue changes have not been timed on iOS.

## Process restart with cached proxies

Generate all six proxies on 51910d85. Keep the isolated test package,
media and data across APK replacements. Force-stop the process before
each archive import and collect a separate application atrace per run.
Run both, overlay, cuts and plain, then reverse the order. Use 50 ms
holds throughout. Each project contributes six releases per build.
The reference pair ran before the experimental pair.

```sh
bun scripts/bench/scrub-settle.ts --cached-matrix path/to/reference/*-both.trace
```

This mode requires one paired timeline acknowledgement, no proxy jobs,
a single process for the measured events and three completed releases.
Seek counts include intermediate requests. A release at zero means the
requested frame was already acknowledged when the gesture ended.
Run the visual checks as well. Closing a player can end an open trace.

An AVC low-latency experiment on 6b8f418d never emitted the decoder
selection marker on this device. These runs cannot establish the effect
of low-latency decoding. A separate full trace on 51910d85 showed two
combined releases with another seek after lift. They waited 41 and 64 ms
to issue it, then spent 142 and 187 ms finishing it. This diagnostic run
is excluded from both pairs.

In 54100e70 the preview compositor could select the first queued
secondary texture immediately when its timestamp matched the primary
exactly. Other timestamps kept the usual nearest-frame selection.
Values below are medians in ms, with 51910d85 first in each pair.

| Project | Native acknowledgement | Seek | Settle | Maximum settle | Within 100 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Plain | 520 / 464 | 51.8 / 52.3 | 0 / 0 | 55 / 0.1 | 6 / 6 |
| Dissolves | 549 / 498 | 78.4 / 68.3 | 7.9 / 10.7 | 126 / 60 | 5 / 6 |
| Overlay | 530 / 525 | 110.9 / 99.5 | 52.5 / 33.2 | 92 / 140 | 6 / 4 |
| Both | 530 / 557 | 124.7 / 126.1 | 117.2 / 87.8 | 172 / 156 | 0 / 3 |

All 24 corresponding preview crops matched across builds. Both builds
passed the combined playback check. No timeout occurred in 48 releases.
The overlay missed the budget on the first gesture in both experimental
runs. Combined individual seeks remained above 120 ms at the median.
The two runs per project cannot establish a consistent improvement.
Discarded the compositor experiment and kept the existing Media3 revisions.
