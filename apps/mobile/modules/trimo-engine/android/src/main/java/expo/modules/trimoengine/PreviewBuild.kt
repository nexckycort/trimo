package expo.modules.trimoengine

import android.os.Handler
import android.os.Looper
import android.os.Trace
import android.util.Log
import androidx.annotation.OptIn
import androidx.media3.common.util.UnstableApi
import androidx.media3.transformer.Composition
import java.util.concurrent.Executors

internal data class PreviewBuildKey(val timeline: EngineTimeline, val width: Int, val height: Int) {
  companion object {
    fun of(timeline: EngineTimeline, surfaceWidth: Int, surfaceHeight: Int): PreviewBuildKey? {
      val width = previewRenderWidth(timeline.canvas, surfaceWidth, surfaceHeight) ?: return null
      return PreviewBuildKey(timeline, width, evenSize(width.toFloat() * timeline.canvas.height / timeline.canvas.width))
    }
  }
}

@OptIn(UnstableApi::class)
internal class PreviewBuilt(val live: LiveTimeline, val composition: Composition?)

@OptIn(UnstableApi::class)
internal object PreviewBuilds {
  private val executor = Executors.newSingleThreadExecutor { Thread(it, "TrimoComposition") }

  // Its own handler: the preview clears every message of the one it owns when it releases a player.
  private val main = Handler(Looper.getMainLooper())

  fun pending() = PendingBuild(executor, { main.post(it) }, ::build)

  private fun build(key: PreviewBuildKey): PreviewBuilt {
    Trace.beginSection("trimo:composition-build")
    try {
      val live = LiveTimeline(key.timeline.withRealtimeMattes(), key.timeline.canvas.fps)
      return PreviewBuilt(live, CompositionFactory.build(live, key.width, key.height))
    } catch (e: Exception) {
      Log.e("TrimoPreviewView", "Composition failed", e)
      throw e
    } finally {
      Trace.endSection()
    }
  }
}
