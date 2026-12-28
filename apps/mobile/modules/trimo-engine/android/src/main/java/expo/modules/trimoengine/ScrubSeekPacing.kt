package expo.modules.trimoengine

import android.os.Handler
import android.os.SystemClock

internal class ScrubSeekPacing(
  private val handler: Handler,
  intervalMs: Long = SCRUB_INTERVAL_MS,
  seek: () -> Unit,
) {
  private val deadline = SeekDeadline(intervalMs)
  private var scheduled = false
  private val resume = Runnable {
    scheduled = false
    seek()
  }

  fun moved() = deadline.moved(SystemClock.uptimeMillis())

  fun defer(): Boolean {
    val now = SystemClock.uptimeMillis()
    val nextSeekMs = deadline.dueAt()
    if (now >= nextSeekMs) {
      if (scheduled) handler.removeCallbacks(resume)
      scheduled = false
      deadline.started(now)
      return false
    }
    if (!scheduled) scheduled = handler.postAtTime(resume, nextSeekMs)
    return scheduled
  }

  fun reset() {
    if (scheduled) handler.removeCallbacks(resume)
    scheduled = false
    deadline.reset()
  }

  private companion object {
    const val SCRUB_INTERVAL_MS = 120L
  }
}

internal class SeekDeadline(private val intervalMs: Long) {
  private var nextMs = 0L
  private var quietMs = Long.MAX_VALUE

  fun moved(nowMs: Long) {
    quietMs = nowMs + QUIET_MS
  }

  fun dueAt() = minOf(nextMs, quietMs)

  fun started(nowMs: Long) {
    nextMs = nowMs + intervalMs
    quietMs = Long.MAX_VALUE
  }

  fun reset() {
    nextMs = 0L
    quietMs = Long.MAX_VALUE
  }

  private companion object {
    const val QUIET_MS = 50L
  }
}
