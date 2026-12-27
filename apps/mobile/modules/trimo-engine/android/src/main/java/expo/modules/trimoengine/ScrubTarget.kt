package expo.modules.trimoengine

import androidx.media3.common.C

internal class ScrubTarget {
  var positionMs = C.TIME_UNSET

  fun rendered(seekMs: Long, redrawPending: Boolean) {
    if (!redrawPending && positionMs == seekMs) positionMs = C.TIME_UNSET
  }

  fun take(): Long {
    val target = positionMs
    positionMs = C.TIME_UNSET
    return target
  }
}
