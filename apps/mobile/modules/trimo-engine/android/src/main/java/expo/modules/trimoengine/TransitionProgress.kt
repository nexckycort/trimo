package expo.modules.trimoengine

internal class TransitionProgress {
  private var position = -1L
  private var since = 0L
  private var attempted = false

  fun reset() {
    position = -1L
    attempted = false
  }

  fun stalled(positionMs: Long, nowMs: Long): Boolean {
    if (positionMs != position) {
      if (positionMs > position + 1 || positionMs < position) attempted = false
      position = positionMs
      since = nowMs
      return false
    }
    if (attempted || nowMs - since < 200L) return false
    attempted = true
    return true
  }
}
