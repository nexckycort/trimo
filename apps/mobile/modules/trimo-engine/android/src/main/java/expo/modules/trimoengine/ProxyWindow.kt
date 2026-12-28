package expo.modules.trimoengine

internal class ProxyWindow {
  private var openingUntil = 0L
  private var layered = false
  private var seekingUntil = 0L
  @Volatile
  private var decodeAfter = 0L

  fun timeline(nowMs: Long, layered: Boolean, opening: Boolean) {
    this.layered = layered
    if (!layered) decodeAfter = 0
    if (opening) openingUntil = nowMs + 900
  }

  fun rendered(nowMs: Long) {
    if (nowMs < decodeAfter) decodeAfter = nowMs
    openingUntil = 0
  }

  fun scrub(nowMs: Long, active: Boolean = true) {
    seekingUntil = nowMs + 1_200
    if (active && layered && nowMs >= decodeAfter + RESUME_MS) decodeAfter = nowMs + MAX_PAUSE_MS
  }

  fun yieldDecode(nowMs: Long) = nowMs < decodeAfter

  fun remaining(nowMs: Long, downscaling: Boolean = false): Long {
    val waitForFrame = layered || !downscaling
    return (maxOf(if (waitForFrame) openingUntil else 0L, seekingUntil) - nowMs).coerceAtLeast(0)
  }

  fun reset() {
    openingUntil = 0
    seekingUntil = 0
    decodeAfter = 0
  }

  private companion object {
    const val MAX_PAUSE_MS = 320L
    const val RESUME_MS = 80L
  }
}
