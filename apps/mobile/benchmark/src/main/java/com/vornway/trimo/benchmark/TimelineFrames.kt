package com.vornway.trimo.benchmark

import androidx.benchmark.macro.ExperimentalMetricApi
import androidx.benchmark.macro.TraceMetric
import androidx.benchmark.traceprocessor.TraceProcessor
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToLong

@OptIn(ExperimentalMetricApi::class)
class TimelineFramesMetric(private val refreshRate: Float, private val pinch: Boolean = false) : TraceMetric() {
  override fun getMeasurements(captureInfo: CaptureInfo, traceSession: TraceProcessor.Session): List<Measurement> {
    val windows = traceSession
      .query("SELECT ts, ts + dur AS until FROM slice WHERE name = '${Bench.DRAG}' AND dur > 0 ORDER BY ts")
      .map { Span(it.long("ts"), it.long("until")) }
      .toList()
    if (pinch) {
      check(windows.size == 4) { "Expected four pinch gestures" }
      val seeks = traceSession.query("SELECT ts FROM slice WHERE name = 'trimo:seek'")
      check(seeks.none { seek -> windows.any { seek.long("ts") in it } }) { "Pinch triggered scrubbing" }
    }
    val vsyncs = traceSession
      .query("SELECT c.ts AS ts FROM counter c JOIN counter_track t ON c.track_id = t.id WHERE t.name = 'VSYNC-app' ORDER BY c.ts")
      .map { it.long("ts") }
      .toList()
    val periods = vsyncs.zipWithNext().filter { (from) -> windows.any { from in it } }.map { (from, to) -> to - from }.sorted()
    val period = if (periods.size >= MIN_VSYNCS) periods[periods.size / 2].toDouble() else 1e9 / refreshRate
    val latches = traceSession.surfaceLatches()
      .filter { latch -> windows.any { latch.ts in it.from..it.until + (2 * period).toLong() } }
      .toList()
    val timeline = latches.groupingBy { it.layer }.eachCount().maxByOrNull { it.value }?.key
    val shown = latches.filter { it.layer == timeline }.map { it.ts }
    val work = traceSession.query(uiThread("s.depth = 0 AND s.dur > 0")).map { Span(it.long("ts"), it.long("until")) }.toList()
    val swaps = traceSession.query(uiThread("s.name GLOB 'eglSwapBuffers*'")).map { it.long("ts") }.toList()
    val drags = windows.map { drag(it, shown, work, swaps, period) }
    if (pinch) check(drags.all { it.frames >= 2 }) { "Pinch produced no measurable frame interval" }
    val frames = drags.sumOf { it.frames }
    val dropped = drags.sumOf { it.dropped }
    val busyGaps = drags.flatMap { it.busyGapsMs }.sorted()
    val seconds = windows.sumOf { it.until - it.from } / 1e9
    val lostCpus = traceSession
      .query("SELECT COUNT(DISTINCT idx) AS cpus FROM stats WHERE name IN ('ftrace_cpu_has_data_loss', 'ftrace_cpu_overrun_delta') AND value > 0")
      .firstOrNull()?.long("cpus") ?: 0
    return listOf(
      Measurement("timelineFps", if (frames > 0) 1e9 / period * frames / (frames + dropped) else 0.0),
      Measurement("displayHz", 1e9 / period),
      Measurement("timelineFrameCount", frames.toDouble()),
      Measurement("timelineDroppedFrames", dropped.toDouble()),
      Measurement("timelineDroppedPercent", if (frames > 0) dropped * 100.0 / (frames + dropped) else 0.0),
      Measurement("timelineActivationMs", drags.sumOf { it.activationMs }),
      Measurement("timelineDwellMs", drags.sumOf { it.dwellMs }),
      Measurement("timelineTailMs", drags.sumOf { it.tailMs }),
      Measurement("timelineDoublePresents", drags.sumOf { it.doublePresents }.toDouble()),
      Measurement("timelineFrameP50Ms", percentile(busyGaps, 0.5)),
      Measurement("timelineFrameP90Ms", percentile(busyGaps, 0.9)),
      Measurement("timelineFrameP99Ms", percentile(busyGaps, 0.99)),
      Measurement("timelineFrameMaxMs", busyGaps.lastOrNull() ?: 0.0),
      Measurement("previewFps", if (seconds > 0) (latches.size - shown.size) / seconds else 0.0),
      Measurement("traceLostCpus", lostCpus.toDouble()),
    )
  }

  private fun drag(window: Span, latched: List<Long>, work: List<Span>, swaps: List<Long>, period: Double): Drag {
    val shown = latched.filter { it in window.from..window.until + (2 * period).toLong() }
    val presents = swaps.filter { it in window }
    val doublePresents = work.count { frame -> presents.count { it in frame } > 1 }
    if (shown.isEmpty()) return Drag(0, 0L, 0.0, 0.0, (window.until - window.from) / 1e6, doublePresents, emptyList())
    val gaps = shown.zipWithNext().map { (from, to) ->
      val missed = max(0L, ((to - from) / period).roundToLong() - 1)
      val drawnFrom = from - period.toLong()
      val drawnUntil = to - period.toLong()
      val busy = work.sumOf { max(0L, min(it.until, drawnUntil) - max(it.from, drawnFrom)) }
      val unlatched = presents.count { it > from && it < to - 1.5 * period }
      Gap((to - from) / 1e6, missed, min(missed, max((busy / period).roundToLong(), unlatched.toLong())))
    }
    return Drag(
      frames = shown.size,
      dropped = gaps.sumOf { it.dropped },
      activationMs = (shown.first() - window.from) / 1e6,
      dwellMs = gaps.sumOf { it.missed - it.dropped } * period / 1e6,
      tailMs = max(0L, window.until - shown.last()) / 1e6,
      doublePresents = doublePresents,
      busyGapsMs = gaps.filter { it.missed == it.dropped }.map { it.ms },
    )
  }

  private fun percentile(sorted: List<Double>, fraction: Double) =
    if (sorted.isEmpty()) 0.0 else sorted[((sorted.size - 1) * fraction).roundToLong().toInt()]

  private fun uiThread(filter: String) = """
    SELECT s.ts AS ts, s.ts + s.dur AS until
    FROM slice s
    JOIN thread_track tt ON s.track_id = tt.id
    JOIN thread t USING(utid)
    JOIN process p USING(upid)
    LEFT JOIN slice parent ON parent.id = s.parent_id
    WHERE p.name = '${Bench.TARGET}' AND t.tid = p.pid AND $filter
      AND (parent.name IS NULL OR parent.name NOT GLOB 'eglSwapBuffers*')
    ORDER BY s.ts
  """.trimIndent()

  private class Span(val from: Long, val until: Long) {
    operator fun contains(ts: Long) = ts in from..until
  }

  private class Gap(val ms: Double, val missed: Long, val dropped: Long)

  private class Drag(
    val frames: Int,
    val dropped: Long,
    val activationMs: Double,
    val dwellMs: Double,
    val tailMs: Double,
    val doublePresents: Int,
    val busyGapsMs: List<Double>,
  )

  private companion object {
    const val MIN_VSYNCS = 30
  }
}

internal class Latch(val ts: Long, val layer: String)

@OptIn(ExperimentalMetricApi::class)
internal fun TraceProcessor.Session.surfaceLatches() =
  query(
    """
    SELECT c.ts AS ts, t.name AS name
    FROM (SELECT track_id, ts, value, LAG(value) OVER (PARTITION BY track_id ORDER BY ts) AS queued FROM counter) c
    JOIN counter_track t ON c.track_id = t.id
    WHERE t.name GLOB 'BufferTX - *SurfaceView[[]${Bench.TARGET}/*'
      AND t.name NOT GLOB '* (Mirror)#*' AND c.value < c.queued
    ORDER BY c.ts
    """.trimIndent(),
  ).map { Latch(it.long("ts"), it.string("name")) }
