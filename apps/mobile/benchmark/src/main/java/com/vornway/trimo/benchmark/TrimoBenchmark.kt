package com.vornway.trimo.benchmark

import android.os.SystemClock
import androidx.benchmark.ExperimentalBenchmarkConfigApi
import androidx.benchmark.ExperimentalConfig
import androidx.benchmark.macro.BaselineProfileMode
import androidx.benchmark.macro.CompilationMode
import androidx.benchmark.macro.ExperimentalMacrobenchmarkApi
import androidx.benchmark.macro.MacrobenchmarkScope
import androidx.benchmark.macro.Metric
import androidx.benchmark.macro.StartupMode
import androidx.benchmark.macro.StartupTimingMetric
import androidx.benchmark.macro.junit4.MacrobenchmarkRule
import androidx.benchmark.perfetto.ExperimentalPerfettoCaptureApi
import androidx.benchmark.perfetto.PerfettoConfig
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.FixMethodOrder
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TestWatcher
import org.junit.runner.Description
import org.junit.runner.RunWith
import org.junit.runners.MethodSorters

@RunWith(AndroidJUnit4::class)
@FixMethodOrder(MethodSorters.NAME_ASCENDING)
@OptIn(ExperimentalMacrobenchmarkApi::class, ExperimentalBenchmarkConfigApi::class, ExperimentalPerfettoCaptureApi::class)
class TrimoBenchmark {
  private val editor = Editor()

  @get:Rule val benchmark = MacrobenchmarkRule()

  @Before fun english() {
    editor.device.executeShellCommand("cmd locale set-app-locales ${Bench.TARGET} --locales en-US")
  }

  @get:Rule val snapshots = object : TestWatcher() {
    override fun failed(e: Throwable, description: Description) = editor.snapshot(description.methodName)
  }

  @Test fun t01_importProject() = measure(
    SectionMetric("import", "import"),
    SectionMetric("timeline", "previewReady"),
    SectionMetric("proxy", "proxy"),
    RecordedMetric("backgroundWorkMs"),
    iterations = 1,
    trace = SECTIONS_ONLY,
  ) {
    editor.import(this, "bench-simple")
    Recorded["backgroundWorkMs"] = editor.waitIdle(BACKGROUND_WORK_MS)
  }

  @Test fun t02_importLayeredProject() = measure(
    SectionMetric("import", "import"),
    SectionMetric("timeline", "previewReady"),
    iterations = 1,
    trace = SECTIONS_ONLY,
  ) {
    editor.import(this, "bench-layered")
    editor.waitIdle(BACKGROUND_WORK_MS)
  }

  @Test fun t03_coldStart() = coldStart(CompilationMode.Ignore())

  private fun coldStart(mode: CompilationMode) = benchmark.measureRepeated(
    packageName = Bench.TARGET,
    metrics = listOf(StartupTimingMetric(), FullyDrawnMetric()),
    compilationMode = mode,
    startupMode = StartupMode.COLD,
    iterations = 8,
    setupBlock = {
      editor.showProjects(this)
      editor.home()
    },
  ) {
    startActivityAndWait()
    editor.awaitProjects()
    SystemClock.sleep(500)
  }

  @Test fun t13_coldStartCompiled() {
    assumeTrue(InstrumentationRegistry.getArguments().getString("trimo.baselineProfile") == "true")
    coldStart(CompilationMode.Partial(BaselineProfileMode.Require))
  }

  @Test fun t04_openProjectAfterLaunch() = measure(
    SectionMetric("open-project", "openProject"),
    SectionMetric("timeline", "previewReady"),
    iterations = 3,
    setup = {
      editor.showProjects(this)
      killProcess()
      editor.launch(this)
      editor.awaitProjects()
      editor.waitIdle(SETTLE_MS)
    },
  ) {
    editor.tap(Bench.SIMPLE)
    editor.awaitEditor()
    SystemClock.sleep(3_000)
  }

  @Test fun t05_openProjectWarm() = measure(
    SectionMetric("open-project", "openProject"),
    SectionMetric("timeline", "previewReady"),
    iterations = 4,
    setup = {
      editor.openEditor(this, Bench.SIMPLE)
      editor.showProjects(this)
      editor.waitIdle(SETTLE_MS)
    },
  ) {
    editor.tap(Bench.SIMPLE)
    editor.awaitEditor()
    SystemClock.sleep(3_000)
  }

  @Test fun t06_timelineDrag() = measure(
    TimelineFramesMetric(editor.refreshRate),
    SectionMetric("seek", "scrubSeek"),
    RecordedMetric("pssMb"),
    iterations = 3,
    trace = FRAMES,
    setup = { edit(this, Bench.SIMPLE) },
  ) {
    editor.scrub(0.85f, 0.15f, 5_000, HOLD_MS, Bench.DRAG)
    SystemClock.sleep(1_000)
    editor.scrub(0.15f, 0.85f, 5_000, HOLD_MS, Bench.DRAG)
    SystemClock.sleep(1_500)
    Recorded["pssMb"] = editor.pssMb()
  }

  @Test fun t07_timelineFling() = measure(
    TimelineFramesMetric(editor.refreshRate),
    SectionMetric("seek", "scrubSeek"),
    iterations = 3,
    trace = FRAMES,
    setup = { edit(this, Bench.SIMPLE) },
  ) {
    listOf(0.8f to 0.4f, 0.8f to 0.4f, 0.2f to 0.6f, 0.2f to 0.6f).forEach { (from, to) ->
      android.os.Trace.beginSection(Bench.DRAG)
      editor.scrub(from, to, 150)
      SystemClock.sleep(1_500)
      android.os.Trace.endSection()
    }
    SystemClock.sleep(1_500)
  }

  @Test fun t07b_timelinePinch() = measure(
    TimelineFramesMetric(editor.refreshRate, pinch = true),
    iterations = 3,
    trace = FRAMES,
    setup = {
      editor.showProjects(this)
      edit(this, Bench.SIMPLE)
      editor.scrub(0.8f, 0.3f, 600, HOLD_MS)
      editor.waitIdle(SETTLE_MS)
    },
  ) {
    listOf(0.2f to 0.8f, 0.8f to 0.15f, 0.15f to 0.8f, 0.8f to 0.2f).forEach { (from, to) ->
      editor.pinch(from, to, 1_500)
      SystemClock.sleep(600)
    }
    editor.showProjects(this)
  }

  @Test fun t08_scrubSettle() = measure(
    ScrubSettleMetric(),
    SectionMetric("seek", "scrubSeek"),
    iterations = 6,
    setup = { edit(this, Bench.SIMPLE) },
  ) {
    if (iteration!! % 2 == 0) editor.scrub(0.8f, 0.3f, 700, HOLD_MS, Bench.GESTURE)
    else editor.scrub(0.3f, 0.8f, 700, HOLD_MS, Bench.GESTURE)
    SystemClock.sleep(3_000)
  }

  @Test fun t09_playAfterTap() = playAfterTap(scrub = false)

  @Test fun t09b_playAfterScrub() = playAfterTap(scrub = true)

  private fun playAfterTap(scrub: Boolean) = measure(
    SectionMetric("play-tap", "playTap"),
    SectionMetric("play", "playStart"),
    iterations = 5,
    setup = { edit(this, Bench.SIMPLE) },
  ) {
    if (scrub) editor.scrub(0.7f, 0.4f, 700, 80, Bench.GESTURE)
    editor.tap(Editor.PLAY)
    SystemClock.sleep(2_000)
    editor.tap(Editor.PAUSE)
    SystemClock.sleep(1_000)
  }

  @Test fun t10_splitDeleteUndo() = measure(
    SectionMetric("edit", "edit", expectedCount = 4),
    EditFramesMetric(),
    SectionMetric("timeline", "previewApply", expectedCount = 2),
    iterations = 4,
    setup = {
      edit(this, Bench.SIMPLE)
      if (editor.has(SPLIT)) editor.device.pressBack()
      editor.rewind()
      editor.scrub(0.6f, 0.4f, 600, HOLD_MS)
      editor.waitIdle(SETTLE_MS)
      if (!editor.has(SPLIT)) editor.selectClip()
      if (!editor.enabled(SPLIT)) {
        if (editor.has(SPLIT)) editor.device.pressBack()
        editor.scrub(0.85f, 0.15f, 600, HOLD_MS)
        editor.waitIdle(SETTLE_MS)
        editor.selectClip()
      }
      check(editor.enabled(SPLIT)) { "The playhead must be inside a splittable clip" }
    },
  ) {
    listOf(SPLIT, DELETE, UNDO, UNDO).forEach {
      android.os.Trace.beginSection(EDIT_WINDOW)
      editor.tap(it)
      editor.waitIdle(SETTLE_MS)
      android.os.Trace.endSection()
    }
  }

  @Test fun t11_layeredScrub() = measure(
    TimelineFramesMetric(editor.refreshRate),
    ScrubSettleMetric(),
    SectionMetric("seek", "scrubSeek"),
    RecordedMetric("pssMb"),
    iterations = 3,
    trace = FRAMES,
    setup = { edit(this, Bench.LAYERED) },
  ) {
    editor.scrub(0.85f, 0.15f, 4_000, HOLD_MS, Bench.DRAG)
    SystemClock.sleep(1_000)
    editor.scrub(0.15f, 0.85f, 4_000, HOLD_MS, Bench.DRAG)
    SystemClock.sleep(2_000)
    editor.scrub(0.7f, 0.4f, 700, HOLD_MS, Bench.GESTURE)
    SystemClock.sleep(4_000)
    Recorded["pssMb"] = editor.pssMb()
  }

  @Test fun t12_export() = measure(
    SectionMetric("export", "export"),
    RecordedMetric("exportSaved"),
    iterations = 1,
    trace = SECTIONS_ONLY,
    setup = { edit(this, Bench.SIMPLE) },
  ) {
    editor.tap(EXPORT)
    Recorded["exportSaved"] = if (editor.awaitText(SAVED, EXPORT_MS)) 1.0 else 0.0
    editor.tapText(DONE)
  }

  private fun edit(scope: MacrobenchmarkScope, project: String) {
    if (!editor.inEditor() || !editor.device.hasObject(androidx.test.uiautomator.By.text(project))) {
      editor.openEditor(scope, project)
    }
    if (editor.has(Editor.PAUSE)) editor.tap(Editor.PAUSE)
    editor.waitIdle(SETTLE_MS)
  }

  private fun measure(
    vararg metrics: Metric,
    iterations: Int,
    trace: String? = null,
    setup: MacrobenchmarkScope.() -> Unit = {},
    block: MacrobenchmarkScope.() -> Unit,
  ) = benchmark.measureRepeated(
    packageName = Bench.TARGET,
    metrics = metrics.toList(),
    iterations = iterations,
    experimentalConfig = ExperimentalConfig(perfettoConfig = trace?.let(PerfettoConfig::Text)),
    compilationMode = CompilationMode.Ignore(),
    setupBlock = setup,
    measureBlock = block,
  )

  private companion object {
    const val HOLD_MS = 300L
    const val SETTLE_MS = 10_000L
    const val BACKGROUND_WORK_MS = 120_000L
    const val EXPORT_MS = 600_000L
    const val SPLIT = "Split"
    const val DELETE = "Delete"
    const val UNDO = "Undo"
    const val EXPORT = "Export"
    const val SAVED = "Saved to gallery"
    const val DONE = "Done"

    val SECTIONS_ONLY = """
      buffers { size_kb: 16384 fill_policy: RING_BUFFER }
      data_sources { config { name: "linux.ftrace" ftrace_config {
        atrace_apps: "${Bench.TARGET}"
        atrace_apps: "${InstrumentationRegistry.getInstrumentation().context.packageName}"
      } } }
      data_sources { config { name: "linux.process_stats" process_stats_config { scan_all_processes_on_start: true } } }
      write_into_file: true
      file_write_period_ms: 2500
      flush_period_ms: 5000
    """.trimIndent()

    val FRAMES = """
      buffers { size_kb: 65536 fill_policy: RING_BUFFER }
      buffers { size_kb: 4096 fill_policy: RING_BUFFER }
      data_sources { config { name: "linux.ftrace" target_buffer: 0 ftrace_config {
        ftrace_events: "sched/sched_switch"
        ftrace_events: "sched/sched_waking"
        ftrace_events: "sched/sched_process_exit"
        ftrace_events: "sched/sched_process_free"
        ftrace_events: "task/task_newtask"
        ftrace_events: "task/task_rename"
        atrace_categories: "gfx"
        atrace_categories: "input"
        atrace_categories: "view"
        atrace_categories: "wm"
        atrace_apps: "${Bench.TARGET}"
        atrace_apps: "${InstrumentationRegistry.getInstrumentation().context.packageName}"
        buffer_size_kb: 8192
        drain_period_ms: 100
        compact_sched { enabled: true }
      } } }
      data_sources { config { name: "linux.process_stats" target_buffer: 1 process_stats_config { scan_all_processes_on_start: true } } }
      write_into_file: true
      file_write_period_ms: 2500
      flush_period_ms: 5000
    """.trimIndent()
  }
}
