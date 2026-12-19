package androidx.media3.transformer

import android.content.Context
import androidx.annotation.OptIn
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.audio.DefaultAudioSink
import androidx.media3.exoplayer.audio.ForwardingAudioSink
import java.nio.ByteBuffer

@OptIn(UnstableApi::class)
object PreviewPlayers {
  // In Media3's package: the builder's switch for video prewarming is package-private.
  fun builder(context: Context, scrubbing: () -> Boolean): CompositionPlayer.Builder {
    val sink = object : ForwardingAudioSink(DefaultAudioSink.Builder(context).build()) {
      override fun handleBuffer(buffer: ByteBuffer, presentationTimeUs: Long, encodedAccessUnitCount: Int) =
        !scrubbing() && super.handleBuffer(buffer, presentationTimeUs, encodedAccessUnitCount)
    }
    return CompositionPlayer.Builder(context).setVideoPrewarmingEnabled(false).setAudioSink(sink)
  }
}
