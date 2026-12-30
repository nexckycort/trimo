package expo.modules.trimoengine

internal const val RETRY_MS = 50L

internal class TransitionProgress {
  private var frameUs = -1L
  private var framePositionMs = -1L
  private var videoRetried = false
  private var position = -1L
  private var since = 0L
  private var advanced = false
  private var retryPosition = -1L
  private var retried = false
  var isStalled = false
    private set

  fun videoStalled(composedUs: Long, positionMs: Long): Boolean {
    if (framePositionMs < 0 || composedUs != frameUs || positionMs < framePositionMs) {
      frameUs = composedUs
      framePositionMs = positionMs
      videoRetried = false
      return false
    }
    if (videoRetried || positionMs - framePositionMs < 400L) return false
    videoRetried = true
    return true
  }

  fun reset() {
    framePositionMs = -1L
    position = -1L
    advanced = false
    retried = false
    isStalled = false
  }

  fun takeRetry(ready: Boolean): Boolean {
    if (!isStalled || retried || !ready) return false
    retryPosition = position
    retried = true
    return true
  }

  fun stalled(positionMs: Long, nowMs: Long): Boolean {
    if (positionMs != position) {
      if (!retried || positionMs > retryPosition + RETRY_MS || positionMs < position) {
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
