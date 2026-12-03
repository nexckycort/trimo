package expo.modules.trimoengine

import android.content.ContentResolver
import android.content.Context
import android.media.MediaMetadataRetriever
import android.net.Uri

object VideoProbe {
  fun probe(context: Context, uri: String): Map<String, Double> {
    val parsed = Uri.parse(uri)
    val retriever = MediaMetadataRetriever()
    try {
      if (parsed.scheme == null || parsed.scheme == ContentResolver.SCHEME_FILE) {
        retriever.setDataSource(parsed.path)
      } else {
        retriever.setDataSource(context, parsed)
      }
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
