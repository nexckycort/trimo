package expo.modules.trimoengine

import android.content.ContentResolver
import android.content.Context
import android.media.MediaMetadataRetriever
import android.net.Uri
import java.io.File
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

object MediaSize {
  fun scaledShortSide(context: Context, uri: Uri, maxLongSide: Int): Int? {
    val retriever = MediaMetadataRetriever()
    try {
      if (uri.scheme == null || uri.scheme == ContentResolver.SCHEME_FILE) {
        retriever.setDataSource(uri.path)
      } else {
        retriever.setDataSource(context, uri)
      }
      val width = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH)?.toIntOrNull()
      val height = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT)?.toIntOrNull()
      if (width == null || height == null) return null
      val longSide = max(width, height)
      if (longSide <= maxLongSide) return null
      val shortSide = (min(width, height) * maxLongSide.toFloat() / longSide).roundToInt()
      return (shortSide / 2 * 2).coerceAtLeast(2)
    } finally {
      retriever.release()
    }
  }

  fun fileOf(uri: String): File {
    val parsed = Uri.parse(uri)
    require(parsed.scheme == null || parsed.scheme == ContentResolver.SCHEME_FILE) { "Not a file URI: $uri" }
    return File(requireNotNull(parsed.path) { "Not a file URI: $uri" })
  }
}
