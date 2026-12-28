package expo.modules.trimoengine

import android.media.metrics.LogSessionId
import android.os.SystemClock
import android.view.Surface
import androidx.annotation.OptIn
import androidx.media3.common.Format
import androidx.media3.common.util.UnstableApi
import androidx.media3.decoder.DecoderInputBuffer
import androidx.media3.transformer.Codec

@OptIn(UnstableApi::class)
internal class ProxyDecoders(private val factory: Codec.DecoderFactory) : Codec.DecoderFactory by factory {
  override fun createForVideoDecoding(
    format: Format,
    outputSurface: Surface,
    requestSdrToneMapping: Boolean,
    logSessionId: LogSessionId?,
  ): Codec {
    val codec = factory.createForVideoDecoding(format, outputSurface, requestSdrToneMapping, logSessionId)
    if (maxOf(format.width, format.height) < 3840) return codec
    return object : Codec by codec {
      override fun maybeDequeueInputBuffer(inputBuffer: DecoderInputBuffer): Boolean =
        !EngineActivity.proxyWindow.yieldDecode(SystemClock.uptimeMillis()) && codec.maybeDequeueInputBuffer(inputBuffer)
    }
  }
}
