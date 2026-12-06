package com.vornway.trimo.benchmark

import androidx.benchmark.macro.ExperimentalMetricApi
import androidx.benchmark.macro.TraceMetric
import androidx.benchmark.traceprocessor.TraceProcessor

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
class ScrubSettleMetric : TraceMetric() {
  override fun getMeasurements(captureInfo: CaptureInfo, traceSession: TraceProcessor.Session): List<Measurement> {
    val stopped = traceSession
      .query("SELECT MAX(ts + dur) AS at FROM slice WHERE name = '${Bench.GESTURE}' AND dur > 0")
      .firstOrNull()?.nullableLong("at") ?: return listOf(Measurement("scrubSettleMs", 0.0))
    val seeks = traceSession
      .query("SELECT ts, ts + dur AS until FROM slice WHERE name = 'trimo:seek' AND dur >= 0 AND ts + dur > $stopped ORDER BY ts")
      .map { it.long("ts") to it.long("until") }
      .toList()
    val chained = seeks.fold(stopped) { settled, (startedAt, until) ->
      if (startedAt <= settled + CHAIN_NS) maxOf(settled, until) else settled
    }
    val lifted = traceSession
      .query("SELECT MAX(ts + dur) AS at FROM slice WHERE name = 'trimo:scrub-settle' AND dur > 0 AND ts > $stopped")
      .firstOrNull()?.nullableLong("at") ?: stopped
    return listOf(Measurement("scrubSettleMs", (maxOf(chained, lifted) - stopped) / 1e6))
  }

  private companion object {
    const val CHAIN_NS = 34_000_000L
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
