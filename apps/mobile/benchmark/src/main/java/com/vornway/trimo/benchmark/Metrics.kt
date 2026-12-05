package com.vornway.trimo.benchmark

import androidx.benchmark.macro.ExperimentalMetricApi
import androidx.benchmark.macro.TraceMetric
import androidx.benchmark.traceprocessor.TraceProcessor
import kotlin.math.roundToLong

@OptIn(ExperimentalMetricApi::class)
class SectionMetric(private val section: String, private val label: String) : TraceMetric() {
  override fun getMeasurements(captureInfo: CaptureInfo, traceSession: TraceProcessor.Session): List<Measurement> {
    val durations = traceSession
      .query("SELECT dur FROM slice WHERE name = 'trimo:$section' AND dur >= 0")
      .map { it.long("dur") / 1e6 }
      .toList()
    return listOf(
      Measurement("${label}MaxMs", durations.maxOrNull() ?: 0.0),
      Measurement("${label}AvgMs", durations.average().takeUnless { it.isNaN() } ?: 0.0),
      Measurement("${label}Count", durations.size.toDouble()),
    )
  }
}

@OptIn(ExperimentalMetricApi::class)
class TimelineFramesMetric(private val refreshRate: Float) : TraceMetric() {
  override fun getMeasurements(captureInfo: CaptureInfo, traceSession: TraceProcessor.Session): List<Measurement> {
    val seconds = traceSession
      .query("SELECT dur FROM slice WHERE name = '${Bench.DRAG}' AND dur > 0")
      .sumOf { it.long("dur") } / 1e9
    val swaps = traceSession.query(swapsIn(captureInfo.targetPackageName)).map {
      Swap(it.long("ts"), it.long("win"), it.long("main") == 1L)
    }.toList()
    val timeline = swaps.filter { it.main }
    val gaps = timeline.zipWithNext().filter { (a, b) -> a.window == b.window }.map { (a, b) -> (b.ts - a.ts) / 1e6 }.sorted()
    val periodMs = 1000.0 / refreshRate
    val dropped = gaps.filter { it > periodMs * 1.5 }.sumOf { (it / periodMs).roundToLong() - 1 }
    val expected = timeline.size + dropped
    return listOf(
      Measurement("timelineFps", if (seconds > 0) timeline.size / seconds else 0.0),
      Measurement("timelineFrameCount", timeline.size.toDouble()),
      Measurement("timelineDroppedFrames", dropped.toDouble()),
      Measurement("timelineDroppedPercent", if (expected > 0) dropped * 100.0 / expected else 0.0),
      Measurement("timelineFrameP50Ms", percentile(gaps, 0.5)),
      Measurement("timelineFrameP90Ms", percentile(gaps, 0.9)),
      Measurement("timelineFrameP99Ms", percentile(gaps, 0.99)),
      Measurement("timelineFrameMaxMs", gaps.lastOrNull() ?: 0.0),
      Measurement("previewFps", if (seconds > 0) (swaps.size - timeline.size) / seconds else 0.0),
    )
  }

  private fun percentile(sorted: List<Double>, fraction: Double) =
    if (sorted.isEmpty()) 0.0 else sorted[((sorted.size - 1) * fraction).roundToLong().toInt()]

  private fun swapsIn(packageName: String) = """
    SELECT s.ts AS ts, w.id AS win, t.tid = p.pid AS main
    FROM slice s
    JOIN thread_track tt ON s.track_id = tt.id
    JOIN thread t USING(utid)
    JOIN process p USING(upid)
    JOIN slice w ON w.name = '${Bench.DRAG}' AND w.dur > 0 AND s.ts BETWEEN w.ts AND w.ts + w.dur
    LEFT JOIN slice parent ON parent.id = s.parent_id
    WHERE p.name = '$packageName' AND s.name GLOB 'eglSwapBuffers*' AND t.name != 'RenderThread'
      AND (parent.name IS NULL OR parent.name NOT GLOB 'eglSwapBuffers*')
    ORDER BY s.ts
  """.trimIndent()

  private class Swap(val ts: Long, val window: Long, val main: Boolean)
}

@OptIn(ExperimentalMetricApi::class)
class ScrubSettleMetric : TraceMetric() {
  override fun getMeasurements(captureInfo: CaptureInfo, traceSession: TraceProcessor.Session): List<Measurement> {
    val released = traceSession
      .query("SELECT MAX(ts + dur) AS at FROM slice WHERE name = '${Bench.GESTURE}' AND dur > 0")
      .firstOrNull()?.nullableLong("at")
    val settled = traceSession
      .query("SELECT MAX(ts + dur) AS at FROM slice WHERE name IN ('trimo:seek', 'trimo:scrub-settle') AND dur >= 0")
      .firstOrNull()?.nullableLong("at")
    val settleMs = if (released == null || settled == null) 0.0 else ((settled - released) / 1e6).coerceAtLeast(0.0)
    return listOf(Measurement("scrubSettleMs", settleMs))
  }
}

@OptIn(ExperimentalMetricApi::class)
class FullyDrawnMetric : TraceMetric() {
  override fun getMeasurements(captureInfo: CaptureInfo, traceSession: TraceProcessor.Session): List<Measurement> {
    val launched = traceSession
      .query(
        "SELECT MIN(ts) AS at FROM slice WHERE name GLOB 'launchingActivity#*' " +
          "OR name = 'launching: ${captureInfo.targetPackageName}'",
      )
      .firstOrNull()?.nullableLong("at")
    val drawn = traceSession
      .query("SELECT MIN(ts + dur) AS at FROM slice WHERE name GLOB 'reportFullyDrawn() for *'")
      .firstOrNull()?.nullableLong("at")
    val elapsedMs = if (launched == null || drawn == null) 0.0 else (drawn - launched) / 1e6
    return listOf(Measurement("projectsListMs", elapsedMs))
  }
}

object Recorded {
  private val values = HashMap<String, Double>()

  operator fun set(name: String, value: Double) {
    values[name] = value
  }

  operator fun get(name: String) = values[name] ?: 0.0
}

@OptIn(ExperimentalMetricApi::class)
class RecordedMetric(private vararg val names: String) : TraceMetric() {
  override fun getMeasurements(captureInfo: CaptureInfo, traceSession: TraceProcessor.Session) =
    names.map { Measurement(it, Recorded[it]) }
}
