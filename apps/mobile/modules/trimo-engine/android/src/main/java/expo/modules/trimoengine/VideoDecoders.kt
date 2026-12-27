package expo.modules.trimoengine

import android.media.MediaCodec
import android.media.MediaCodecList
import android.media.MediaExtractor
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

  internal fun started(codec: MediaCodec, format: MediaFormat, surface: Surface?): MediaCodec {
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

internal fun MediaExtractor.selectVideoTrack(): Int {
  val track = (0 until trackCount).first {
    getTrackFormat(it).getString(MediaFormat.KEY_MIME)?.startsWith("video/") == true
  }
  selectTrack(track)
  return track
}

internal fun queueInputs(extractor: MediaExtractor, codec: MediaCodec): Boolean {
  while (true) {
    val index = codec.dequeueInputBuffer(0)
    if (index < 0) return false
    val buffer = codec.getInputBuffer(index) ?: return false
    val size = extractor.readSampleData(buffer, 0)
    if (size < 0) {
      codec.queueInputBuffer(index, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
      return true
    }
    codec.queueInputBuffer(index, 0, size, extractor.sampleTime, 0)
    extractor.advance()
  }
}
