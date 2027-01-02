package expo.modules.trimoengine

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
    "maxFrameRate" to (uris.maxOfOrNull { uri -> videoTracks(context, uri).maxOfOrNull(::frameRateOf) ?: 0f } ?: 0f).toDouble(),
  )

  fun sourceFormats(context: Context, uris: List<String>): List<Map<String, Any?>> =
    uris.map { videoTracks(context, it).firstOrNull() }.map { format ->
      mapOf(
        "mime" to format?.getString(MediaFormat.KEY_MIME),
        "width" to format?.intOrNull(MediaFormat.KEY_WIDTH),
        "height" to format?.intOrNull(MediaFormat.KEY_HEIGHT),
        "profile" to format?.intOrNull(MediaFormat.KEY_PROFILE),
        "hdr" to (format?.intOrNull(MediaFormat.KEY_COLOR_TRANSFER) in HDR_TRANSFERS),
      )
    }

  private val HDR_TRANSFERS = setOf(MediaFormat.COLOR_TRANSFER_HLG, MediaFormat.COLOR_TRANSFER_ST2084)

  private fun MediaFormat.intOrNull(key: String) = if (containsKey(key)) getInteger(key) else null

  // A file that cannot be read is not silent: the export has to report it.
  fun silentUris(context: Context, uris: Set<String>): Set<String> =
    uris.filterTo(mutableSetOf()) { uri ->
      val tracks = tracks(context, uri)
      tracks.isNotEmpty() && tracks.none { it.isKind("audio/") }
    }

  private fun videoTracks(context: Context, uri: String) = tracks(context, uri).filter { it.isKind("video/") }

  private fun MediaFormat.isKind(prefix: String) = getString(MediaFormat.KEY_MIME)?.startsWith(prefix) == true

  private fun tracks(context: Context, uri: String): List<MediaFormat> {
    val extractor = MediaExtractor()
    return try {
      val parsed = Uri.parse(uri)
      extractor.setDataSource(context, parsed, null)
      (0 until extractor.trackCount).map { extractor.getTrackFormat(it) }
    } catch (error: Exception) {
      emptyList()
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
