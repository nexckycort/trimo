package com.vornway.trimo.benchmark

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.graphics.Path
import android.os.SystemClock
import android.view.accessibility.AccessibilityEvent
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

class GestureService : AccessibilityService() {
  override fun onServiceConnected() {
    instance = this
  }

  override fun onUnbind(intent: android.content.Intent?): Boolean {
    instance = null
    return super.onUnbind(intent)
  }

  override fun onAccessibilityEvent(event: AccessibilityEvent?) = Unit

  override fun onInterrupt() = Unit

  fun drag(fromX: Float, toX: Float, y: Float, durationMs: Long, holdMs: Long, onStopped: () -> Unit) {
    val move = GestureDescription.StrokeDescription(line(fromX, toX, y), 0, durationMs, holdMs > 0)
    perform(durationMs, onStopped, move)
    if (holdMs > 0) perform(holdMs, {}, move.continueStroke(hold(toX, y), 0, holdMs, false))
  }

  fun pinch(centerX: Float, y: Float, fromSpan: Float, toSpan: Float, durationMs: Long) = perform(
    durationMs,
    {},
    GestureDescription.StrokeDescription(line(centerX - fromSpan / 2, centerX - toSpan / 2, y), 0, durationMs),
    GestureDescription.StrokeDescription(line(centerX + fromSpan / 2, centerX + toSpan / 2, y), 0, durationMs),
  )

  private fun perform(durationMs: Long, onMoved: () -> Unit, vararg strokes: GestureDescription.StrokeDescription) {
    val done = CountDownLatch(1)
    var cancelled = false
    val gesture = GestureDescription.Builder().apply { strokes.forEach(::addStroke) }.build()
    val callback = object : GestureResultCallback() {
      override fun onCompleted(gestureDescription: GestureDescription?) = done.countDown()

      override fun onCancelled(gestureDescription: GestureDescription?) {
        cancelled = true
        done.countDown()
      }
    }
    check(dispatchGesture(gesture, callback, null)) { "The gesture was not dispatched" }
    SystemClock.sleep(durationMs)
    onMoved()
    check(done.await(durationMs + TIMEOUT_MS, TimeUnit.MILLISECONDS)) { "The gesture timed out" }
    check(!cancelled) { "The gesture was cancelled" }
  }

  private fun line(fromX: Float, toX: Float, y: Float) = Path().apply {
    moveTo(fromX, y)
    lineTo(toX, y)
  }

  private fun hold(x: Float, y: Float) = Path().apply {
    moveTo(x, y)
    lineTo(x, y + 1)
  }

  companion object {
    private const val TIMEOUT_MS = 3_000L

    @Volatile var instance: GestureService? = null
  }
}
