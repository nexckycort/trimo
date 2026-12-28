# Android preview audio output

Xiaomi 11T Pro, Android 14, isolated ARM64 release. Use the restart
scenario in [the transition benchmark](2026-12-27-resume.md). Each row
uses three fresh imports of the same layered 1080p project with AAC.
The first play follows the return gesture. Resume follows another seek.

Milliseconds from the app's play trace to the first video surface
presentation followed by two more within 50 ms of each preceding frame.
Match SurfaceFlinger presentation timestamps to the trace using the
difference between elapsed realtime and monotonic clocks. Exclude the
timeline surface by its refresh rate. This does not measure touch input
delay or acoustic onset.

| Experiment | First play | Resume |
| --- | --- | --- |
| 09a64f46 | 204, 189, 187 | 344, 256, 258 |
| 90 ms PCM buffer | 188, 204, 201 | 204, 203, 204 |
| 50 ms start threshold | 206, 204, 186 | 276, 187, 221 |
| Low latency request | 98, 152, 113 | 203, 221, 221 |
| Layered PCM only (final) | 116, 100, 95 | 221, 222, 204 |

The smaller buffer sacrifices headroom and the lower start threshold
gave mixed results. Neither changed the deep buffer output. With the
low latency request, AudioFlinger showed the primary mixer supporting
FAST, with the original 22,050 frame capacity at 44.1 kHz. This does
not establish FAST admission for the individual track. No underruns
appeared in the active track samples. Resume still exceeded 150 ms.

## Scope

The simple project had no clear gain. In three additional runs with the
same gestures on bench-plain, the control took 186, 202 and 207 ms to
start and 221, 203 and 361 ms to resume. Requesting low latency for PCM
took 200, 239 and 203 ms to start and 241, 239 and 238 ms to resume.
Keep the standard sink for that player. On layered projects, request
low latency only for ordinary linear PCM on API 26 and above. Android
chooses the actual output. Export uses a separate path.

## Clock check

In a separate instrumented build, the final audio sink clock and the
first advancing video callback were within 1 ms of each other at start
and resume in three layered runs. Their startup times were 71–92 ms
and 186–206 ms respectively. During playback, interpolating the audio
clock at scheduled video release gave segment median video leads of
18–29 ms, with a maximum absolute difference of 44 ms. Two earlier
diagnostic runs using the default output and a 500 ms watchdog grace
period had medians of 7–23 ms. This compares internal timestamps before
presentation. Check physical A/V sync on reference hardware before
shipping. The diagnostic counters are absent from the release build.
