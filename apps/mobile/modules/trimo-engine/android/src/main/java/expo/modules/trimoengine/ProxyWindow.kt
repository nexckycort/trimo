package expo.modules.trimoengine

internal class ProxyWindow {
  private var openingUntil = 0L
  private var layered = false
  private var seekingUntil = 0L

  fun opening(nowMs: Long, layered: Boolean = true) {
    this.layered = layered
    openingUntil = nowMs + 900
  }

  fun rendered() {
    openingUntil = 0
  }

  fun scrub(nowMs: Long) {
    seekingUntil = nowMs + 1_200
  }

  fun remaining(nowMs: Long, downscaling: Boolean = false): Long {
    val waitForFrame = layered || !downscaling
    return (maxOf(if (waitForFrame) openingUntil else 0L, seekingUntil) - nowMs).coerceAtLeast(0)
  }

  fun reset() {
    openingUntil = 0
    seekingUntil = 0
  }
}
