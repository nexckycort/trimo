# Android emulator comparison, 2026-12-06

Three builds on the same emulator, back to back, to compare a fix against main. **These are emulator numbers.** The emulator decodes and draws in software, so nothing here answers a budget in [`performance.md`](../performance.md): read each row only as build against build. The device runs (Galaxy A06, Xiaomi 11T Pro) with the corrected metrics are still pending.

## Setup

| | |
| --- | --- |
| Emulator | AVD `trimo_api36_8gb`, Android 16 (API 36), x86_64, 8 GB, 60 Hz, software GPU (`swiftshader_indirect`) and decoder |
| Builds | main at `137aa60`; main plus #264 (one draw per frame); main plus the seek change below |
| Suite | `t06`, `t07`, `t07b`, `t08`, `t11` of the [benchmark suite](../../apps/mobile/benchmark/README.md) with the metrics from #236 and #263, 3 iterations, median (range) |
| Session | One pass per build, a fresh boot of the emulator before each; `traceLostCpus` was 0 in every scenario |

## Timeline frames

| Scenario | Metric | main | One draw per frame (#264) |
| --- | --- | --- | --- |
| Drag, 2 × 5 s | Frames with two presents | 2 (1–4) | 0 (0–0) |
| Drag, 2 × 5 s | Timeline fps | 32.4 (31.9–33.0) | 37.5 (32.9–38.0) |
| Drag, 2 × 5 s | Frames shown | 270 (264–282) | 335 (302–343) |
| Drag, layered project | Frames with two presents | 2 (0–2) | 0 (0–0) |
| Drag, layered project | Timeline fps | 26.7 (23.7–27.8) | 30.8 (29.3–31.3) |
| Pinch, 4 × 1.5 s | Frames with two presents | 2 (2–2) | 0 (0–0) |
| Pinch, 4 × 1.5 s | Timeline fps | 40.7 (33.7–44.7) | 39.5 (38.8–48.6) |
| Fling | Frames with two presents | 3 (2–4) | 0 (0–0) |
| Fling | Timeline fps | 44.8 (43.1–45.5) | 38.1 (37.6–41.3) |

- **The double present is real and #264 removes it.** On main, one Choreographer frame sometimes delivers two touch events, and each one records and presents the timeline. With #264 no frame presents twice, and the draw stays in the same frame as the touch.
- **The drag shows more frames with it; the fling does not.** The third build, which has main's timeline code, flung at 38.9 fps (36.4–46.5) in the same session, so the fling's spread on this emulator is wider than the difference. The fling result is not established either way.
- **How often a real finger hits the double present is unknown.** The injected touches do it a few times per drag. A touch panel batches its events differently.

## Scrub settle

| Scenario | Metric | main | Seek kept while buffering |
| --- | --- | --- | --- |
| Simple project | Settle | 324 ms (310–363) | 312 ms (310–317) |
| Simple project | Seek | 171 ms (164–197) | 177 ms (169–188) |
| Layered project | Settle | 816 ms (362–1018) | 781 ms (466–1144) |
| Layered project | Seek, as traced | 445 ms (439–513) | 845 ms (803–919) |
| Layered project | Preview frames per second while dragging | 0.9 (0.5–0.9) | 0.7 (0.6–1.1) |

- **Why the layered preview freezes while the finger moves.** Where a video overlay sits over the main track, a seek takes 600–950 ms here: three inputs have to restart, and Media3's compositor waits for two frames from each secondary input. The preview gives up on a seek after 500 ms and starts the next one, so no seek in that stretch ever lands. The frame for the last position arrives 100–450 ms after its timeout, once the finger rests. main's 445 ms "seek" is that timeout, not a frame.
- **Keeping a buffering seek alive does not fix it.** With the seek allowed to finish (up to 2 s) the trace shows the real seek time, 845 ms, but the preview shows no more frames and the settle is the same within the spread. The change is on the branch `fix/engine-layered-seek-starvation` and has no PR. What would help is a shorter layered seek, and that has to be measured on a phone: software decoding dominates it here.
- **The same pattern was seen on the Xiaomi 11T Pro**: every seek timed out from the overlay's start until the playhead left it. Whether the cause there is also a seek longer than 500 ms was not traced.
- **Simple-project settle is about two seeks long** on this emulator: 171 ms per seek, 324 ms to settle.

## Corrections to the 2026-12-05 run

The [Xiaomi 11T Pro run](android-2026-12-05.md) used the metrics from before #236. Two of its explanations were wrong:

- **Scrub settle was not 310 ms.** The old metric ended at the finger lift, which the test does 300 ms after the stop, so it could never read less than 300 ms. Re-read from the same traces, the settle on that phone is 46–124 ms.
- **The 190–470 ms timeline gaps were mostly not real.** Those traces lost kernel events on the busy CPUs (`ftrace_cpu_has_data_loss`), and the old metric counted the holes, the snap dwell and the gesture's activation as dropped frames. Counted at SurfaceFlinger on the #232 build, a 10 s drag on that phone shows 502–509 frames with 3–9 dropped.

Neither correction is a new measurement: both come from the old traces, and the phone has to be run again with the current suite.

## Not measured

- Any physical phone with the current suite, at 60 or 120 Hz.
- The device budgets for dropped frames and scrub settle.
- The layered seek time on a phone, and whether the freeze there has the same cause.
