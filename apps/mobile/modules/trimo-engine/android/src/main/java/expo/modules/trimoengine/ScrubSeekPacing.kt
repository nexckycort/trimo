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
  private var lastMoveMs = 0L
  private var lastGapMs = MAX_QUIET_MS

  fun moved(nowMs: Long) {
    val gapMs = nowMs - lastMoveMs
    val waitMs = (maxOf(gapMs, lastGapMs) + JITTER_MS).coerceIn(MIN_QUIET_MS, MAX_QUIET_MS)
    val dueMs = nowMs + waitMs
    quietMs = if (quietMs == Long.MAX_VALUE) dueMs else maxOf(quietMs, dueMs)
    lastGapMs = gapMs
    lastMoveMs = nowMs
  }

  fun dueAt() = minOf(nextMs, quietMs)

  fun started(nowMs: Long) {
    nextMs = nowMs + intervalMs
    quietMs = Long.MAX_VALUE
  }

  fun reset() {
    nextMs = 0L
    lastMoveMs = 0L
    lastGapMs = MAX_QUIET_MS
    quietMs = Long.MAX_VALUE
  }

  private companion object {
    const val MIN_QUIET_MS = 24L
    const val MAX_QUIET_MS = 50L
    const val JITTER_MS = 8L
  }
}
