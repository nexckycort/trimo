package com.vornway.trimo.benchmark

import android.app.UiAutomation
import android.content.Context
import android.os.SystemClock
import android.provider.Settings
import android.view.InputDevice
import android.view.MotionEvent

class Touch(private val context: Context, private val automation: () -> UiAutomation) {
  fun drag(fromX: Float, toX: Float, y: Float, durationMs: Long, holdMs: Long = 0, onStopped: () -> Unit = {}) {
    gestures()?.let { return it.drag(fromX, toX, y, durationMs, holdMs, onStopped) }
    val downAt = SystemClock.uptimeMillis()
    send(MotionEvent.ACTION_DOWN, downAt, downAt, fromX, y)
    // The down waits for the app; a slow one must not eat the gesture's duration.
    val movedAt = SystemClock.uptimeMillis()
    while (true) {
      val elapsed = SystemClock.uptimeMillis() - movedAt
      if (elapsed >= durationMs) break
      send(MotionEvent.ACTION_MOVE, downAt, movedAt + elapsed, fromX + (toX - fromX) * elapsed / durationMs, y)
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

  fun pinch(centerX: Float, y: Float, fromSpan: Float, toSpan: Float, durationMs: Long) {
    gestures()?.let { return it.pinch(centerX, y, fromSpan, toSpan, durationMs) }
    val downAt = SystemClock.uptimeMillis()
    sendPair(MotionEvent.ACTION_DOWN, 1, downAt, downAt, centerX, y, fromSpan)
    sendPair(MotionEvent.ACTION_POINTER_DOWN or (1 shl MotionEvent.ACTION_POINTER_INDEX_SHIFT), 2, downAt, downAt, centerX, y, fromSpan)
    val movedAt = SystemClock.uptimeMillis()
    while (true) {
      val elapsed = SystemClock.uptimeMillis() - movedAt
      if (elapsed >= durationMs) break
      sendPair(MotionEvent.ACTION_MOVE, 2, downAt, movedAt + elapsed, centerX, y, fromSpan + (toSpan - fromSpan) * elapsed / durationMs)
      SystemClock.sleep(MOVE_INTERVAL_MS)
    }
    val upAt = SystemClock.uptimeMillis()
    sendPair(MotionEvent.ACTION_MOVE, 2, downAt, upAt, centerX, y, toSpan)
    sendPair(MotionEvent.ACTION_POINTER_UP or (1 shl MotionEvent.ACTION_POINTER_INDEX_SHIFT), 2, downAt, upAt, centerX, y, toSpan)
    sendPair(MotionEvent.ACTION_UP, 1, downAt, upAt, centerX, y, toSpan)
  }

  private fun sendPair(action: Int, pointers: Int, downAt: Long, at: Long, centerX: Float, y: Float, span: Float) {
    val properties = Array(pointers) { index ->
      MotionEvent.PointerProperties().apply {
        id = index
        toolType = MotionEvent.TOOL_TYPE_FINGER
      }
    }
    val coords = Array(pointers) { index ->
      MotionEvent.PointerCoords().apply {
        x = centerX + (if (index == 0) -span else span) / 2
        this.y = y
        pressure = 1f
        size = 1f
      }
    }
    val event = MotionEvent.obtain(downAt, at, action, pointers, properties, coords, 0, 0, 1f, 1f, 0, 0, InputDevice.SOURCE_TOUCHSCREEN, 0)
    automation().injectInputEvent(event, action != MotionEvent.ACTION_MOVE)
    event.recycle()
  }

  private fun gestures(): GestureService? {
    val enabled = Settings.Secure.getString(context.contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES)
    if (enabled?.contains(context.packageName) != true) return null
    automation()
    val deadline = SystemClock.uptimeMillis() + SERVICE_MS
    while (GestureService.instance == null && SystemClock.uptimeMillis() < deadline) SystemClock.sleep(100)
    return checkNotNull(GestureService.instance) { "The gesture service is enabled but did not connect" }
  }

  private fun send(action: Int, downAt: Long, at: Long, x: Float, y: Float) {
    val event = MotionEvent.obtain(downAt, at, action, x, y, 0)
    event.source = InputDevice.SOURCE_TOUCHSCREEN
    automation().injectInputEvent(event, action != MotionEvent.ACTION_MOVE)
    event.recycle()
  }

  private companion object {
    const val MOVE_INTERVAL_MS = 8L
    const val SERVICE_MS = 10_000L
  }
}
