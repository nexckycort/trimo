package expo.modules.trimoengine

import android.os.Handler

private const val CROP_INTERVAL_MS = 32L

internal class LiveCrop(
  handler: Handler,
  private val live: () -> LiveTimeline?,
  private val redraw: (Boolean) -> Unit,
) {
  private val pacing = ScrubSeekPacing(handler, CROP_INTERVAL_MS) { show() }
  private var replays = false

  fun set(atUs: Long, crop: FloatArray) {
    replays = live()?.crop(atUs, crop) ?: return
    show()
  }

  fun reset() = pacing.reset()

  private fun show() {
    if (!pacing.defer()) redraw(replays)
  }
}
