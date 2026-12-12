package expo.modules.trimoengine

import android.os.Handler
import androidx.annotation.OptIn
import androidx.media3.common.util.UnstableApi
import androidx.media3.transformer.CompositionPlayer

@OptIn(UnstableApi::class)
internal class PreviewPlayback(
  private val handler: Handler,
  private val player: () -> CompositionPlayer?,
  private val durationUs: () -> Long,
  private val emitTime: (Long) -> Unit,
  private val onEnded: () -> Unit,
) {
  private val tick = object : Runnable {
    override fun run() {
      val p = player() ?: return
      if (p.currentPosition * 1000 >= durationUs()) return ended()
      emitTime(p.currentPosition)
      if (p.isPlaying) handler.postDelayed(this, TICK_MS)
    }
  }

  fun playingChanged(isPlaying: Boolean) {
    handler.removeCallbacks(tick)
    EngineActivity.previewPlaying = isPlaying
    if (isPlaying) {
      EngineTrace.end("play")
      handler.post(tick)
      return
    }
    player()?.let { emitTime(it.currentPosition) }
  }

  fun ended() {
    val p = player() ?: return
    if (!p.playWhenReady) return
    p.pause()
    emitTime(durationUs() / 1000)
    onEnded()
  }

  private companion object {
    const val TICK_MS = 100L
  }
}
