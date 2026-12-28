package expo.modules.trimoengine

internal class ExportStall(private val limitMs: Long) {
  @Volatile private var written = false
  private var checkedMs: Long? = null
  private var idleMs = 0L
  private var frozen = false

  fun sampleWritten() {
    written = true
  }

  fun isStalled(nowMs: Long): Boolean {
    check(nowMs)
    return idleMs >= limitMs
  }

  fun wasFrozen(nowMs: Long): Boolean {
    check(nowMs)
    return frozen
  }

  // Android freezes an app in the background, so a long gap between two checks is not time the export had to work.
  private fun check(nowMs: Long) {
    val gapMs = nowMs - (checkedMs ?: nowMs)
    checkedMs = nowMs
    if (gapMs >= MAX_CHECK_GAP_MS) frozen = true
    idleMs = if (written) 0L else idleMs + gapMs.coerceAtMost(MAX_CHECK_GAP_MS)
    written = false
  }

  private companion object {
    const val MAX_CHECK_GAP_MS = 1_000L
  }
}
