package com.vornway.trimo.benchmark

import android.os.SystemClock
import androidx.benchmark.macro.junit4.BaselineProfileRule
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.uiautomator.By
import androidx.test.uiautomator.Until
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class BaselineProfileGenerator {
  private val editor = Editor()

  @get:Rule val rule = BaselineProfileRule()

  @Test fun generate() = rule.collect(
    packageName = Bench.TARGET,
    maxIterations = 6,
    includeInStartupProfile = true,
  ) {
    editor.home()
    startActivityAndWait()
    if (!editor.device.wait(Until.hasObject(By.pkg(Bench.TARGET).desc(Bench.SIMPLE)), PROJECTS_MS)) {
      editor.import(this, "bench-simple")
      editor.waitIdle(IMPORT_IDLE_MS)
      editor.showProjects(this)
    }
    editor.tap(Bench.SIMPLE)
    editor.awaitEditor()
    SystemClock.sleep(2_000)
    editor.scrub(0.8f, 0.3f, 1_500, 300)
    SystemClock.sleep(1_000)
    editor.tap(Editor.PLAY)
    SystemClock.sleep(1_500)
    editor.tap(Editor.PAUSE)
    SystemClock.sleep(500)
    editor.showProjects(this)
  }

  private companion object {
    const val PROJECTS_MS = 8_000L
    const val IMPORT_IDLE_MS = 120_000L
  }
}
