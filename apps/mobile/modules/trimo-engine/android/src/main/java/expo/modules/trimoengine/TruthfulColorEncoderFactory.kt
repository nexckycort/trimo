package expo.modules.trimoengine

import android.media.metrics.LogSessionId
import android.util.Log
import androidx.annotation.OptIn
import androidx.media3.common.ColorInfo
import androidx.media3.common.Format
import androidx.media3.common.util.UnstableApi
import androidx.media3.transformer.Codec
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.FutureTask
import kotlin.concurrent.thread

@OptIn(UnstableApi::class)
class TruthfulColorEncoderFactory(private val encoders: Codec.EncoderFactory) : Codec.EncoderFactory {
  override fun createForAudioEncoding(format: Format, logSessionId: LogSessionId?): Codec =
    encoders.createForAudioEncoding(format, logSessionId)

  override fun createForVideoEncoding(format: Format, logSessionId: LogSessionId?): Codec =
    encoders.createForVideoEncoding(truthful(format), logSessionId)

  override fun audioNeedsEncoding() = encoders.audioNeedsEncoding()

  override fun videoNeedsEncoding() = encoders.videoNeedsEncoding()

  private fun truthful(format: Format): Format {
    val color = format.colorInfo ?: return format
    if (color.colorSpace !in EncodedColor.SPACES || ColorInfo.isTransferHdr(color)) return format
    val space = runCatching {
      spaces.getOrPut(Request(format.sampleMimeType, format.width, format.height, color)) { measure(format, color) }
    }.getOrElse {
      Log.w(TAG, "Could not measure the encoder's colors", it)
      color.colorSpace
    }
    return format.withSpace(color, space)
  }

  private fun measure(format: Format, color: ColorInfo): Int {
    val probe = FutureTask {
      EncodedColor.truthfulSpace(color.colorSpace) { EncoderColorProbe.encode(encoders, format.withSpace(color, it)) }
    }
    thread(name = "TrimoColorProbe") { probe.run() }
    return probe.get()
  }

  private fun Format.withSpace(color: ColorInfo, space: Int) =
    buildUpon().setColorInfo(color.buildUpon().setColorSpace(space).build()).build()

  private data class Request(val mimeType: String?, val width: Int, val height: Int, val color: ColorInfo)

  private companion object {
    const val TAG = "TruthfulColorEncoder"
    val spaces = ConcurrentHashMap<Request, Int>()
  }
}
