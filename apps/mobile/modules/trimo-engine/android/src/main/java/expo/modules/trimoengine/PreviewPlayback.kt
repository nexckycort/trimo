package expo.modules.trimoengine

import android.os.Handler
import android.os.SystemClock
import android.util.Log
import androidx.annotation.OptIn
import androidx.media3.common.util.UnstableApi
import androidx.media3.transformer.CompositionPlayer

@OptIn(UnstableApi::class)
internal class PreviewPlayback(
  private val handler: Handler,
  private val player: () -> CompositionPlayer?,
  private val durationUs: () -> Long,
  private val emitTime: (Long) -> Unit,
  private val onStall: (Long) -> Unit,
  private val onEnded: () -> Unit,
) {
  private val progress = TransitionProgress()
  var transitions = false
    set(value) {
      field = value
      progress.reset()
    }

  private val tick = object : Runnable {
    override fun run() {
      val p = player() ?: return
      val position = p.currentPosition
      if (position * 1000 >= durationUs()) return ended()
      if (!p.isPlaying) return
      emitTime(position)
      handler.postDelayed(this, TICK_MS)
      if (transitions && progress.stalled(position, SystemClock.uptimeMillis())) {
        Log.w("TrimoPreviewView", "Transition stalled at $position ms, state ${p.playbackState}")
        onStall(position)
      }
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
    val p = player() ?: return
    emitTime(p.currentPosition)
    if (!p.playWhenReady) progress.reset()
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
