package expo.modules.trimoengine

import android.os.Handler
import android.os.SystemClock

internal class ScrubSeekPacing(
  private val handler: Handler,
  private val intervalMs: Long = SCRUB_INTERVAL_MS,
  seek: () -> Unit,
) {
  private var nextSeekMs = 0L
  private var scheduled = false
  private val resume = Runnable {
    scheduled = false
    seek()
  }

  fun defer(): Boolean {
    val now = SystemClock.uptimeMillis()
    if (now >= nextSeekMs) {
      nextSeekMs = now + intervalMs
      return false
    }
    if (!scheduled) scheduled = handler.postAtTime(resume, nextSeekMs)
    return scheduled
  }

  fun reset() {
    if (scheduled) handler.removeCallbacks(resume)
    scheduled = false
    nextSeekMs = 0L
  }

  private companion object {
    const val SCRUB_INTERVAL_MS = 120L
  }
}
