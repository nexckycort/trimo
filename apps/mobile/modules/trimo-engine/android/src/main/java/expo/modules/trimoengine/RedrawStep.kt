package expo.modules.trimoengine

// The player ignores a seek to where it already is, so a redraw in place takes one step away and the next one steps back.
class RedrawStep {
  private var originMs: Long? = null

  fun targetMs(currentMs: Long, durationMs: Long): Long {
    val origin = originMs
    if (origin != null && currentMs == away(origin, durationMs)) {
      originMs = null
      return origin
    }
    originMs = currentMs
    return away(currentMs, durationMs)
  }

  fun reset() {
    originMs = null
  }

  // Forward keeps the items that start at the playhead: landing just before an item starts stalls the layered player.
  private fun away(fromMs: Long, durationMs: Long) = if (fromMs < durationMs) fromMs + 1 else fromMs - 1
}
