package com.vornway.trimo.benchmark

import android.app.UiAutomation
import android.os.SystemClock
import android.view.InputDevice
import android.view.MotionEvent

class Touch(private val automation: UiAutomation) {
  fun drag(fromX: Float, toX: Float, y: Float, durationMs: Long, holdMs: Long = 0, onStopped: () -> Unit = {}) {
    val downAt = SystemClock.uptimeMillis()
    send(MotionEvent.ACTION_DOWN, downAt, downAt, fromX, y)
    while (true) {
      val elapsed = SystemClock.uptimeMillis() - downAt
      if (elapsed >= durationMs) break
      send(MotionEvent.ACTION_MOVE, downAt, downAt + elapsed, fromX + (toX - fromX) * elapsed / durationMs, y)
      SystemClock.sleep(MOVE_INTERVAL_MS)
    }
    send(MotionEvent.ACTION_MOVE, downAt, SystemClock.uptimeMillis(), toX, y)
    onStopped()
    val heldUntil = SystemClock.uptimeMillis() + holdMs
    while (SystemClock.uptimeMillis() < heldUntil) {
      SystemClock.sleep(MOVE_INTERVAL_MS)
      send(MotionEvent.ACTION_MOVE, downAt, SystemClock.uptimeMillis(), toX, y)
    }
    send(MotionEvent.ACTION_UP, downAt, SystemClock.uptimeMillis(), toX, y)
  }

  private fun send(action: Int, downAt: Long, at: Long, x: Float, y: Float) {
    val event = MotionEvent.obtain(downAt, at, action, x, y, 0)
    event.source = InputDevice.SOURCE_TOUCHSCREEN
    automation.injectInputEvent(event, action != MotionEvent.ACTION_MOVE)
    event.recycle()
  }

  private companion object {
    const val MOVE_INTERVAL_MS = 8L
  }
}
