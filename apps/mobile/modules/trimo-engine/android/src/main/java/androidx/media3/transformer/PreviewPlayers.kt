package androidx.media3.transformer

import android.content.Context
import android.media.AudioTrack
import android.os.Build
import androidx.annotation.OptIn
import androidx.media3.common.util.UnstableApi
import androidx.media3.common.util.Util
import androidx.media3.exoplayer.audio.AudioTrackAudioOutputProvider
import androidx.media3.exoplayer.audio.DefaultAudioSink
import androidx.media3.exoplayer.audio.ForwardingAudioSink
import java.nio.ByteBuffer

@OptIn(UnstableApi::class)
object PreviewPlayers {
  // In Media3's package: the builder's switch for video prewarming is package-private.
  fun builder(context: Context, layered: Boolean, scrubbing: () -> Boolean): CompositionPlayer.Builder {
    val builder = DefaultAudioSink.Builder(context)
    if (layered && Build.VERSION.SDK_INT >= 26) {
      val output = AudioTrackAudioOutputProvider.Builder(context)
        .setAudioTrackBuilderModifier { track, config ->
          if (!config.isOffload && !config.isTunneling && Util.isEncodingLinearPcm(config.encoding)) {
            track.setPerformanceMode(AudioTrack.PERFORMANCE_MODE_LOW_LATENCY)
          }
        }
        .build()
      builder.setAudioOutputProvider(output)
    }
    val sink = object : ForwardingAudioSink(builder.build()) {
      override fun handleBuffer(buffer: ByteBuffer, presentationTimeUs: Long, encodedAccessUnitCount: Int) =
        !scrubbing() && super.handleBuffer(buffer, presentationTimeUs, encodedAccessUnitCount)
    }
    return CompositionPlayer.Builder(context).setVideoPrewarmingEnabled(false).setAudioSink(sink)
  }
}
