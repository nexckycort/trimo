package expo.modules.trimoengine

internal class ProxyWindow {
  private var openingUntil = 0L
  private var seekingUntil = 0L

  fun opening(nowMs: Long) {
    openingUntil = nowMs + 900
  }

  fun rendered() {
    openingUntil = 0
  }

  fun scrub(nowMs: Long) {
    seekingUntil = nowMs + 1_200
  }

  fun remaining(nowMs: Long) = (maxOf(openingUntil, seekingUntil) - nowMs).coerceAtLeast(0)

  fun reset() {
    openingUntil = 0
    seekingUntil = 0
  }
}
