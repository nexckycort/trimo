package expo.modules.trimoengine

internal class TransitionProgress {
  private var position = -1L
  private var since = 0L
  private var advanced = false
  private var retried = false
  var isStalled = false
    private set

  fun reset() {
    position = -1L
    advanced = false
    retried = false
    isStalled = false
  }

  fun takeRetry(ready: Boolean): Boolean {
    if (!isStalled || retried || !ready) return false
    retried = true
    return true
  }

  fun stalled(positionMs: Long, nowMs: Long): Boolean {
    if (positionMs != position) {
      if (!retried || positionMs > position + 1 || positionMs < position) {
        advanced = position >= 0 && positionMs > position
        retried = false
        isStalled = false
      }
      position = positionMs
      since = nowMs
      return false
    }
    val thresholdMs = if (advanced) 200L else 300L
    if (isStalled || nowMs - since < thresholdMs) return false
    isStalled = true
    return true
  }
}
