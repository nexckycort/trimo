package expo.modules.trimoengine

import android.content.ContentResolver
import android.content.Context
import android.media.MediaExtractor
import android.media.MediaFormat
import android.net.Uri
import androidx.annotation.OptIn
import androidx.media3.common.MimeTypes
import androidx.media3.common.util.UnstableApi
import androidx.media3.transformer.EncoderUtil

@OptIn(UnstableApi::class)
object ExportCapabilities {
  fun probe(context: Context, uris: List<String>): Map<String, Any> = mapOf(
    "hevc" to EncoderUtil.getSupportedEncoders(MimeTypes.VIDEO_H265)
      .any { EncoderUtil.isHardwareAccelerated(it, MimeTypes.VIDEO_H265) },
    "maxFrameRate" to (uris.maxOfOrNull { frameRate(context, it) } ?: 0f).toDouble(),
  )

  private fun frameRate(context: Context, uri: String): Float {
    val extractor = MediaExtractor()
    return try {
      val parsed = Uri.parse(uri)
      if (parsed.scheme == null || parsed.scheme == ContentResolver.SCHEME_FILE) {
        extractor.setDataSource(parsed.path ?: uri)
      } else {
        extractor.setDataSource(context, parsed, null)
      }
      (0 until extractor.trackCount)
        .map { extractor.getTrackFormat(it) }
        .filter { it.getString(MediaFormat.KEY_MIME)?.startsWith("video/") == true }
        .maxOfOrNull { frameRateOf(it) } ?: 0f
    } catch (error: Exception) {
      0f
    } finally {
      extractor.release()
    }
  }

  // KEY_FRAME_RATE is stored as an Integer by some extractors and as a Float by others.
  private fun frameRateOf(format: MediaFormat): Float {
    if (!format.containsKey(MediaFormat.KEY_FRAME_RATE)) return 0f
    return runCatching { format.getInteger(MediaFormat.KEY_FRAME_RATE).toFloat() }
      .getOrElse { format.getFloat(MediaFormat.KEY_FRAME_RATE) }
  }
}
