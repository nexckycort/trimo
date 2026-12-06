# Reading benchmark results

Where the [benchmark suite](README.md)'s output lands and how to read it.

Everything lands in `/sdcard/Android/media/com.vornway.trimo.benchmark/` on the device, and under `scripts/bench/results/<run>/` (Test Lab) or the folder you pulled to (USB):

| File                                                    | What it is                                                                                                                                            |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `com.vornway.trimo.benchmark-benchmarkData.json`        | Every metric of every test: min, median, max and each run. Written once, **at the end of the pass**. An interrupted pass leaves no JSON, only traces. |
| `TrimoBenchmark_<test>_iter<NNN>_<time>.perfetto-trace` | One Perfetto trace per iteration.                                                                                                                     |
| `<test>.png`, `<test>.xml`                              | Screenshot and window hierarchy of a failed test, taken when it failed. Missing-control failures add `missing-<label>.png`.                           |
| `temporaryScript_*.sh`                                  | Macrobenchmark's scratch files. Ignore them.                                                                                                          |
| `instrument.log` (USB) or `testlab.log` (Test Lab)      | The runner's output: pass/fail per test, stack traces, and each metric with links to the traces of its min, median and max.                           |

`bun scripts/bench/summarize.ts <folder>` reads every `*benchmarkData.json` under the folder and prints one Markdown table with a column per phone. Each cell is `median (min–max)`. `testlab.sh` saves it as `summary.md`.

How to read the numbers:

- Compare a change only against the same phone model, and on Test Lab against the same device and API level.
- Single-iteration scenarios (`t01`, `t02`, `t12`) are one sample, not a median. Say so when you report them.
- A metric at `0` with its `…Count` at `0` means the section never ran. In the December 5 Xiaomi run `proxyCount` was 0, so that run has no proxy timing, not a fast one.
- `traceLostCpus` above 0 means the trace has holes: don't report that scenario's frame numbers. `summarize.ts` lists those scenarios under the table.
- `timelineDroppedFrames` is the budget's number. `timelineDwellMs`, `timelineActivationMs` and `timelineTailMs` are time in which nothing had to be drawn; they are not drops.
- Label every number with the device and whether it is high-end. The Xiaomi 11T Pro used on December 5 is high-end; the A06 is the budget reference.

To see why a number is what it is, open its trace in [ui.perfetto.dev](https://ui.perfetto.dev) and search for the `trimo:` slices (`trimo:seek`, `trimo:open-project`, `trimo:timeline` and so on) and the `bench:drag`/`bench:gesture` windows the test wrote. `Metrics.kt` holds the exact SQL behind each metric; paste it into the Perfetto query tab to check a number by hand.

Record a baseline in `docs/perf/` or `docs/benchmarks/`, with the device, build and date. [`docs/benchmarks/android-2026-12-05.md`](../../../docs/benchmarks/android-2026-12-05.md) is the first USB phone run.
