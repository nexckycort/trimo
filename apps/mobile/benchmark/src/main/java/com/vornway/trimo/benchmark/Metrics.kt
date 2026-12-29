package com.vornway.trimo.benchmark

import androidx.benchmark.macro.ExperimentalMetricApi
import androidx.benchmark.macro.TraceMetric
import androidx.benchmark.traceprocessor.TraceProcessor

@OptIn(ExperimentalMetricApi::class)
class SectionMetric(
  private val section: String,
  private val label: String,
  private val expectedCount: Int? = null,
) : TraceMetric() {
  override fun getMeasurements(captureInfo: CaptureInfo, traceSession: TraceProcessor.Session): List<Measurement> {
    val durations = traceSession
      .query("SELECT dur FROM slice WHERE name = 'trimo:$section' AND dur >= 0")
      .map { it.long("dur") / 1e6 }
      .toList()
    check(expectedCount == null || durations.size == expectedCount) {
      "Expected $expectedCount completed trimo:$section traces for $label, found ${durations.size}"
    }
    val count = Measurement("${label}Count", durations.size.toDouble())
    if (durations.isEmpty()) return listOf(count)
    return listOf(
      Measurement("${label}MaxMs", durations.max()),
      Measurement("${label}AvgMs", durations.average()),
      count,
    )
  }
}

@OptIn(ExperimentalMetricApi::class)
class ScrubSettleMetric : TraceMetric() {
  override fun getMeasurements(captureInfo: CaptureInfo, traceSession: TraceProcessor.Session): List<Measurement> {
    val gesture = traceSession
      .query("SELECT ts, ts + dur AS stopped FROM slice WHERE name = '${Bench.GESTURE}' AND dur > 0 ORDER BY ts DESC LIMIT 1")
      .first()
    val lastSeek = traceSession
      .query("SELECT MAX(ts) AS at FROM slice WHERE name = 'trimo:seek' AND ts >= ${gesture.long("ts")}")
      .first().long("at")
    val latches = traceSession.surfaceLatches().toList()
    val timeline = latches.groupingBy { it.layer }.eachCount().maxByOrNull { it.value }?.key
    val presented = checkNotNull(latches.lastOrNull { it.layer != timeline && it.ts >= lastSeek }) {
      "No preview frame for the final seek"
    }
    return listOf(Measurement("scrubSettleMs", (presented.ts - gesture.long("stopped")).coerceAtLeast(0L) / 1e6))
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
    checkNotNull(launched) { "No activity launch in the trace" }
    checkNotNull(drawn) { "No reportFullyDrawn in the trace" }
    val elapsedMs = (drawn - launched) / 1e6
    return listOf(Measurement("projectsListMs", elapsedMs))
  }
}

object Recorded {
  private val values = HashMap<String, Double>()

  operator fun set(name: String, value: Double) {
    values[name] = value
  }

  operator fun get(name: String) = checkNotNull(values[name]) { "No measurement recorded for $name" }
}

@OptIn(ExperimentalMetricApi::class)
class RecordedMetric(private vararg val names: String) : TraceMetric() {
  override fun getMeasurements(captureInfo: CaptureInfo, traceSession: TraceProcessor.Session) =
    names.map { Measurement(it, Recorded[it]) }
}
