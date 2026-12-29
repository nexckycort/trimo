package com.vornway.trimo.benchmark

import android.accessibilityservice.AccessibilityService
import android.app.UiAutomation
import android.content.Intent
import android.graphics.Rect
import android.os.SystemClock
import android.os.Trace
import android.view.accessibility.AccessibilityNodeInfo
import androidx.benchmark.macro.MacrobenchmarkScope
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.By
import androidx.test.uiautomator.Configurator
import androidx.test.uiautomator.UiDevice
import androidx.test.uiautomator.Until
import java.io.File

object Bench {
  const val TARGET = "com.vornway.trimo2"
  const val SIMPLE = "Bench simple"
  const val LAYERED = "Bench layered"
  const val DRAG = "bench:drag"
  const val GESTURE = "bench:gesture"
}

class Editor {
  private val instrumentation = InstrumentationRegistry.getInstrumentation()
  private val context = instrumentation.context
  private val touch = Touch(context, ::automation)
  val device: UiDevice

  init {
    Configurator.getInstance().waitForIdleTimeout = 0
    Configurator.getInstance().uiAutomationFlags = UiAutomation.FLAG_DONT_SUPPRESS_ACCESSIBILITY_SERVICES
    device = UiDevice.getInstance(instrumentation)
  }

  private fun automation() = instrumentation.getUiAutomation(UiAutomation.FLAG_DONT_SUPPRESS_ACCESSIBILITY_SERVICES)

  private fun requireTarget() {
    check(device.currentPackageName == Bench.TARGET) { "Expected ${Bench.TARGET} in the foreground" }
  }

  fun home() {
    automation().performGlobalAction(AccessibilityService.GLOBAL_ACTION_HOME)
  }

  val refreshRate: Float
    get() = context.getSystemService(android.hardware.display.DisplayManager::class.java).getDisplay(0).refreshRate

  fun launch(scope: MacrobenchmarkScope) {
    val intent = requireNotNull(context.packageManager.getLaunchIntentForPackage(Bench.TARGET))
    scope.startActivityAndWait(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    check(device.wait(Until.hasObject(By.pkg(Bench.TARGET)), LAUNCH_MS)) { "Trimo did not start" }
  }

  fun import(scope: MacrobenchmarkScope, fixture: String) {
    // The shell can't grant this URI, and without a grant the app can't see the benchmark package.
    context.grantUriPermission(Bench.TARGET, FixtureProvider.uriOf(fixture), Intent.FLAG_GRANT_READ_URI_PERMISSION)
    val intent = Intent(Intent.ACTION_VIEW)
      .setDataAndType(FixtureProvider.uriOf(fixture), FixtureProvider.MIME_TYPE)
      .setPackage(Bench.TARGET)
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_GRANT_READ_URI_PERMISSION)
    scope.startActivityAndWait(intent)
    awaitEditor(IMPORT_MS)
    skipOptimizing()
  }

  private fun skipOptimizing() {
    val skip = SKIP.firstOrNull { device.wait(Until.hasObject(By.pkg(Bench.TARGET).text(it)), SKIP_MS) } ?: return
    tapText(skip)
  }

  fun awaitProjects(timeoutMs: Long = LAUNCH_MS) =
    check(device.wait(Until.hasObject(By.pkg(Bench.TARGET).desc(Bench.SIMPLE)), timeoutMs)) { "The projects list did not show" }

  fun awaitEditor(timeoutMs: Long = OPEN_MS) =
    check(
      findControl(PLAY) != null ||
        findControl(PAUSE) != null ||
        device.wait(Until.hasObject(By.pkg(Bench.TARGET).desc(PLAY)), timeoutMs) ||
        device.wait(Until.hasObject(By.pkg(Bench.TARGET).desc(PLAY_ES)), timeoutMs),
    ) { "The editor did not open" }

  fun showProjects(scope: MacrobenchmarkScope) {
    repeat(BACK_ATTEMPTS) {
      if (!device.hasObject(By.pkg(Bench.TARGET))) launch(scope)
      if (device.wait(Until.hasObject(By.pkg(Bench.TARGET).desc(Bench.SIMPLE)), STEP_MS)) return
      requireTarget()
      automation().performGlobalAction(AccessibilityService.GLOBAL_ACTION_BACK)
    }
    launch(scope)
    awaitProjects()
  }

  fun openEditor(scope: MacrobenchmarkScope, project: String) {
    showProjects(scope)
    tap(project)
    awaitEditor()
    waitIdle(SETTLE_MS)
  }

  fun inEditor() = findControl(PLAY) != null || findControl(PAUSE) != null

  fun tap(description: String) {
    val target = findControl(description) ?: device.wait(Until.findObject(By.pkg(Bench.TARGET).desc(description)), STEP_MS)
    if (target == null) snapshot("missing-$description")
    checkNotNull(target) { "Nothing on screen is labelled $description" }
    requireTarget()
    if (!press { node -> controlLabels(description).any { it == node.contentDescription?.toString() } }) target.click()
  }

  fun tapText(text: String, timeoutMs: Long = STEP_MS) {
    check(device.wait(Until.hasObject(By.pkg(Bench.TARGET).text(text)), timeoutMs)) { "No text $text on screen" }
    requireTarget()
    if (!press { it.text?.toString() == text }) device.findObjects(By.pkg(Bench.TARGET).text(text)).maxBy { it.visibleBounds.top }.click()
  }

  fun has(description: String) = findControl(description) != null

  fun enabled(description: String) = device.wait(Until.hasObject(By.pkg(Bench.TARGET).desc(description).enabled(true)), STEP_MS)

  fun awaitText(text: String, timeoutMs: Long) = device.wait(Until.hasObject(By.pkg(Bench.TARGET).text(text)), timeoutMs)

  fun selectClip() {
    val play = checkNotNull(findControl(PLAY)) { "Pause playback before selecting a clip" }
    requireTarget()
    val y = play.visibleBounds.bottom + TRACK_CENTER_DP * density
    check(device.click(device.displayWidth / 2, y.toInt())) { "Could not tap the main track" }
  }

  fun scrub(from: Float, to: Float, durationMs: Long, holdMs: Long = 0, section: String? = null) {
    val play = findControl(PLAY) ?: findControl(PAUSE)
    requireTarget()
    val y = checkNotNull(play) { "The editor is not open" }.visibleBounds.bottom + TRACK_CENTER_DP * density
    val width = device.displayWidth
    if (section != null) Trace.beginSection(section)
    touch.drag(width * from, width * to, y, durationMs, holdMs) {
      if (section != null) Trace.endSection()
    }
  }

  fun pinch(fromSpan: Float, toSpan: Float, durationMs: Long) {
    val play = findControl(PLAY) ?: findControl(PAUSE)
    requireTarget()
    val y = checkNotNull(play) { "The editor is not open" }.visibleBounds.bottom + RULER_CENTER_DP * density
    val width = device.displayWidth
    Trace.beginSection(Bench.DRAG)
    touch.pinch(width / 2f, y, width * fromSpan, width * toSpan, durationMs)
    Trace.endSection()
  }

  fun positionInsideFirstClip() {
    repeat(3) { pinch(0.85f, 0.08f, 500) }
    val play = checkNotNull(findControl(PLAY)) { "Pause playback before positioning the playhead" }
    val y = play.visibleBounds.bottom + RULER_CENTER_DP * density
    val width = device.displayWidth
    repeat(2) {
      requireTarget()
      touch.drag(width * 0.1f, width * 0.9f, y, 400, 300)
    }
    pinch(0.2f, 0.8f, 600)
    requireTarget()
    touch.drag(width * 0.58f, width * 0.42f, y, 600, 300)
    check(device.wait(Until.hasObject(By.pkg(Bench.TARGET).text(Regex("00:0[12] / 00:40").toPattern())), STEP_MS)) {
      "Expected the playhead inside the first four-second clip of Bench simple"
    }
  }

  fun waitIdle(timeoutMs: Long): Double {
    val startedAt = SystemClock.uptimeMillis()
    var calm = 0
    var ticks = cpuTicks()
    while (calm < CALM_SAMPLES && SystemClock.uptimeMillis() - startedAt < timeoutMs) {
      SystemClock.sleep(SAMPLE_MS)
      val next = cpuTicks()
      calm = if (next - ticks <= CALM_TICKS) calm + 1 else 0
      ticks = next
    }
    return (SystemClock.uptimeMillis() - startedAt - CALM_SAMPLES * SAMPLE_MS).coerceAtLeast(0).toDouble()
  }

  fun pssMb(): Double {
    val meminfo = device.executeShellCommand("dumpsys meminfo ${Bench.TARGET}")
    val kb = checkNotNull(TOTAL_PSS.find(meminfo)?.groupValues?.get(1)?.toDoubleOrNull()) {
      "No total PSS for ${Bench.TARGET}"
    }
    return kb / 1024
  }

  fun snapshot(name: String) {
    val dir = context.externalMediaDirs.firstOrNull() ?: return
    runCatching {
      device.takeScreenshot(File(dir, "$name.png"))
      device.dumpWindowHierarchy(File(dir, "$name.xml"))
    }
  }

  private fun press(matches: (AccessibilityNodeInfo) -> Boolean): Boolean {
    val found = mutableListOf<AccessibilityNodeInfo>()
    fun visit(node: AccessibilityNodeInfo?) {
      if (node == null || node.packageName?.toString() != Bench.TARGET) return
      if (matches(node)) found += node
      repeat(node.childCount) { visit(node.getChild(it)) }
    }
    visit(automation().rootInActiveWindow)
    val lowest = found.maxByOrNull { node -> Rect().also(node::getBoundsInScreen).top } ?: return false
    return generateSequence(lowest) { it.parent }.firstOrNull { it.isClickable }
      ?.performAction(AccessibilityNodeInfo.ACTION_CLICK) ?: false
  }

  private val density: Float
    get() = context.resources.displayMetrics.density

  private fun findControl(description: String) =
    controlLabels(description).firstNotNullOfOrNull { device.findObject(By.pkg(Bench.TARGET).desc(it)) }

  private fun controlLabels(description: String) = when (description) {
    PLAY -> listOf(PLAY, PLAY_ES)
    PAUSE -> listOf(PAUSE, PAUSE_ES)
    else -> listOf(description)
  }

  private fun cpuTicks(): Long {
    val pid = device.executeShellCommand("pidof ${Bench.TARGET}").trim().substringBefore(' ')
    if (pid.isEmpty()) return 0
    val fields = device.executeShellCommand("cat /proc/$pid/stat").substringAfterLast(')').trim().split(' ')
    return (fields.getOrNull(11)?.toLongOrNull() ?: 0) + (fields.getOrNull(12)?.toLongOrNull() ?: 0)
  }

  companion object {
    const val PLAY = "Play"
    const val PAUSE = "Pause"
    private const val PLAY_ES = "Reproducir"
    private const val PAUSE_ES = "Pausar"
    private val SKIP = listOf("Skip", "Omitir")
    private const val SKIP_MS = 1_500L
    private const val RULER_CENTER_DP = 15
    private const val TRACK_CENTER_DP = 58
    private const val LAUNCH_MS = 30_000L
    private const val IMPORT_MS = 180_000L
    private const val OPEN_MS = 20_000L
    private const val STEP_MS = 4_000L
    private const val SETTLE_MS = 15_000L
    private const val BACK_ATTEMPTS = 6
    private const val SAMPLE_MS = 500L
    private const val CALM_SAMPLES = 4
    private const val CALM_TICKS = 10L
    private val TOTAL_PSS = Regex("TOTAL(?: PSS:)?\\s+(\\d+)")
  }
}
