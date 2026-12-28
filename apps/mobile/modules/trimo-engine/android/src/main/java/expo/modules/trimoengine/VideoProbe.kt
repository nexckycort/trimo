package expo.modules.trimoengine

import android.content.ContentResolver
import android.media.MediaExtractor
import android.media.MediaFormat
import android.content.Context
import android.media.MediaMetadataRetriever
import android.net.Uri

object VideoProbe {
  fun matchingTimestamps(context: Context, original: String, proxy: String): Boolean =
    matchesProxyTimestamps(sampleTimes(context, original), sampleTimes(context, proxy))

  private fun sampleTimes(context: Context, uri: String): List<Long> =
    withVideoTrack(context, uri) { extractor ->
      firstSample(extractor, uri)
      generateSequence { extractor.sampleTime.takeIf { it >= 0 } }
        .onEach { extractor.advance() }
        .sorted()
        .toList()
    }

  private fun firstSample(extractor: MediaExtractor, uri: String) =
    extractor.sampleTime.takeIf { it >= 0 }
      ?: throw IllegalArgumentException("No video samples in $uri")

  private fun <T> withVideoTrack(context: Context, uri: String, read: (MediaExtractor) -> T): T {
    val extractor = MediaExtractor()
    try {
      val source = Uri.parse(uri)
      if (source.scheme == null || source.scheme == ContentResolver.SCHEME_FILE) {
        extractor.setDataSource(source.path ?: uri)
      } else {
        extractor.setDataSource(context, source, null)
      }
      val video = (0 until extractor.trackCount).firstOrNull {
        extractor.getTrackFormat(it).getString(MediaFormat.KEY_MIME)?.startsWith("video/") == true
      } ?: throw IllegalArgumentException("No video track in $uri")
      extractor.selectTrack(video)
      return read(extractor)
    } finally {
      extractor.release()
    }
  }

  fun probe(context: Context, uri: String): Map<String, Double> {
    val parsed = Uri.parse(uri)
    val retriever = MediaMetadataRetriever()
    try {
      retriever.setDataSource(context, parsed)
      fun read(key: Int) = retriever.extractMetadata(key)?.toDoubleOrNull()
      val durationMs = read(MediaMetadataRetriever.METADATA_KEY_DURATION)
        ?: throw IllegalArgumentException("No duration in $uri")
      val width = read(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH)
        ?: throw IllegalArgumentException("No video track in $uri")
      val height = read(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT) ?: 0.0
      val rotation = read(MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION)?.toInt() ?: 0
      val sideways = rotation % 180 != 0
      return mapOf(
        "durationUs" to durationMs * 1000.0,
        "width" to if (sideways) height else width,
        "height" to if (sideways) width else height,
      )
    } finally {
      retriever.release()
    }
  }
}
