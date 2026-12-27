package expo.modules.trimoengine

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.os.Trace
import androidx.annotation.OptIn
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.MultipleInputVideoGraph
import androidx.media3.exoplayer.image.BitmapFactoryImageDecoder
import androidx.media3.transformer.CompositionPlayer
import androidx.media3.transformer.PreviewPlayers
import java.util.concurrent.Executor
import java.util.concurrent.atomic.AtomicBoolean

@OptIn(UnstableApi::class)
internal object PreviewStartup {
  private class Prepared {
    lateinit var player: CompositionPlayer
    @Volatile var scrubbing: () -> Boolean = { false }
  }

  private val started = AtomicBoolean()
  private val main = Handler(Looper.getMainLooper())
  private var simple: Prepared? = null
  private var layered: Prepared? = null
  private val discard = Runnable {
    simple?.player?.release()
    layered?.player?.release()
    simple = null
    layered = null
  }

  fun warm(context: Context, executor: Executor) {
    if (!started.compareAndSet(false, true)) return
    executor.execute {
      val single = runCatching { build(context, false) }.getOrNull()
      main.post { simple = single }
      val multiple = runCatching { build(context, true) }.getOrNull()
      main.post {
        layered = multiple
        main.postDelayed(discard, 20_000)
      }
    }
  }

  fun take(context: Context, layered: Boolean, scrubbing: () -> Boolean): CompositionPlayer {
    val player = if (layered) this.layered.also { this.layered = null } else simple.also { simple = null }
    val kind = if (layered) "layered" else "simple"
    Trace.beginSection("trimo:player-$kind-" + if (player == null) "cold" else "warm")
    return try {
      (player ?: build(context, layered)).also { it.scrubbing = scrubbing }.player
    } finally {
      Trace.endSection()
    }
  }

  private fun build(context: Context, layered: Boolean): Prepared {
    val prepared = Prepared()
    val builder = PreviewPlayers.builder(context, layered) { prepared.scrubbing() }
      .setLooper(Looper.getMainLooper())
      .setImageDecoderFactory(BitmapFactoryImageDecoder.Factory(context).setMaxOutputSize(2 * MAX_PREVIEW_LONG_SIDE))
      .experimentalSetEnableReplayableCache(true)
      .setLoadControl(previewLoadControl(layered))
    if (layered) builder.setVideoGraphFactory(MultipleInputVideoGraph.Factory())
    prepared.player = builder.build()
    return prepared
  }
}
