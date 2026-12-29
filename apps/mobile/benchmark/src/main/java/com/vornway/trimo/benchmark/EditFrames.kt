package com.vornway.trimo.benchmark

import androidx.benchmark.macro.ExperimentalMetricApi
import androidx.benchmark.macro.TraceMetric
import androidx.benchmark.traceprocessor.TraceProcessor

internal const val EDIT_WINDOW = "bench:edit"

@OptIn(ExperimentalMetricApi::class)
class EditFramesMetric : TraceMetric() {
  override fun getMeasurements(captureInfo: CaptureInfo, traceSession: TraceProcessor.Session): List<Measurement> {
    val windows = traceSession.query(
      "SELECT ts, ts + dur AS until FROM slice WHERE name = '$EDIT_WINDOW' AND dur > 0 ORDER BY ts",
    ).map { it.long("ts") until it.long("until") }.toList()
    check(windows.size == 4) { "Expected split, delete and two undo windows" }
    val edits = traceSession.query("SELECT ts FROM slice WHERE name = 'trimo:edit' AND dur >= 0")
      .map { it.long("ts") }.toList()
    val frames = traceSession.query(
      """
      SELECT s.ts AS ts FROM slice s
      JOIN thread_track tt ON s.track_id = tt.id
      JOIN thread t USING(utid)
      JOIN process p USING(upid)
      WHERE p.name = '${Bench.TARGET}' AND t.tid = p.pid
        AND s.name GLOB 'onFrameAvailable - SurfaceView[[]${Bench.TARGET}/*'
      ORDER BY s.ts
      """.trimIndent(),
    ).map { it.long("ts") }.toList()
    val samples = windows.map { window ->
      val edit = checkNotNull(edits.singleOrNull { it in window }) { "Expected one edit per action" }
      val frame = checkNotNull(frames.firstOrNull { it in edit..window.last }) { "No timeline frame after edit" }
      Sample(edit, frame, window.last)
    }
    val layers = traceSession.surfaceLatches().groupBy { it.layer }
    val timeline = checkNotNull(layers.values.singleOrNull { latches ->
      samples.all { sample -> latches.any { it.ts in sample.frame..sample.end } }
    }) { "Expected one SurfaceView with frames for all four edits" }
    val delays = samples.map { sample ->
      val latch = timeline.first { it.ts in sample.frame..sample.end }
      (latch.ts - sample.edit) / 1e6
    }
    return listOf(
      Measurement("editBufferMaxMs", samples.maxOf { it.frame - it.edit } / 1e6),
      Measurement("editLatchMaxMs", delays.max()),
      Measurement("editLatchAvgMs", delays.average()),
    )
  }

  private class Sample(val edit: Long, val frame: Long, val end: Long)
}
