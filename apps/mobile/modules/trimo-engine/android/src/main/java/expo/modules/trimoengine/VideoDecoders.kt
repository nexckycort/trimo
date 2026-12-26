package expo.modules.trimoengine

import android.media.MediaCodec
import android.media.MediaCodecList
import android.media.MediaFormat
import android.view.Surface

object VideoDecoders {
  fun open(fastest: MediaFormat, format: MediaFormat, surface: Surface): MediaCodec {
    val mime = requireNotNull(format.getString(MediaFormat.KEY_MIME))
    return runCatching { started(MediaCodec.createDecoderByType(mime), fastest, surface) }
      .recoverCatching { started(MediaCodec.createDecoderByType(mime), format, surface) }
      .getOrElse { error ->
        val software = MediaCodecList(MediaCodecList.REGULAR_CODECS).codecInfos.firstOrNull { info ->
          !info.isEncoder && info.supportedTypes.any { it.equals(mime, ignoreCase = true) } &&
            (info.name.startsWith("c2.android.") || info.name.startsWith("OMX.google."))
        } ?: throw error
        started(MediaCodec.createByCodecName(software.name), format, surface)
      }
  }

  private fun started(codec: MediaCodec, format: MediaFormat, surface: Surface): MediaCodec {
    try {
      codec.configure(format, surface, null, 0)
      codec.start()
      return codec
    } catch (error: Exception) {
      codec.release()
      throw error
    }
  }
}
