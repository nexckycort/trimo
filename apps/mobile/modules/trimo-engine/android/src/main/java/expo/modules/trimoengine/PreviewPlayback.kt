package expo.modules.trimoengine

import android.os.Handler
import android.os.SystemClock
import android.util.Log
import androidx.annotation.OptIn
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.transformer.CompositionPlayer

@OptIn(UnstableApi::class)
internal class PreviewPlayback(
  private val handler: Handler,
  private val player: () -> CompositionPlayer?,
  private val live: () -> LiveTimeline?,
  private val emitTime: (Long, Boolean) -> Unit,
  private val canRetry: () -> Boolean,
  private val onStall: (Long) -> Unit,
  private val onEnded: () -> Unit,
) {
  private val progress = TransitionProgress()
  var transitions = false
    set(value) {
      field = value
      progress.reset()
    }

  fun start() {
    val p = player() ?: return
    progress.reset()
    if (p.playbackState == Player.STATE_ENDED || p.currentPosition * 1000 >= (live()?.timeline?.durationUs ?: 0L)) p.seekTo(0)
    p.play()
  }

  private val tick = object : Runnable {
    override fun run() {
      val p = player() ?: return
      val position = p.currentPosition
      if (position * 1000 >= (live()?.timeline?.durationUs ?: 0L)) return ended()
      if (!p.isPlaying) return
      val stalled = progress.stalled(position, SystemClock.uptimeMillis())
      emitTime(position, !progress.isStalled)
      handler.postDelayed(this, TICK_MS)
      if (stalled) {
        Log.w(
          "TrimoPreviewView",
          "Playback clock stalled at $position ms, buffered to ${p.bufferedPosition} ms, state ${p.playbackState}",
        )
      }
      if (!canRetry()) return
      if (progress.isStalled) {
        if (progress.takeRetry(true)) onStall(position)
        return
      }
      if (!transitions) return
      val layers = live()?.layers ?: return
      if (progress.videoStalled(layers.composedUs, position)) onStall(position)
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
    emitTime(p.currentPosition, false)
    if (!p.playWhenReady) progress.reset()
  }

  fun ended() {
    val p = player() ?: return
    if (!p.playWhenReady) return
    p.pause()
    emitTime((live()?.timeline?.durationUs ?: 0L) / 1000, false)
    onEnded()
  }

  private companion object {
    const val TICK_MS = 100L
  }
}

internal class PreviewTimePayload {
  private val values = HashMap<String, Any>(2)

  fun at(positionMs: Long, advancing: Boolean?): HashMap<String, Any> {
    values["timeUs"] = positionMs * 1000.0
    if (advancing == null) values.remove("advancing")
    else values["advancing"] = advancing
    return values
  }
}
