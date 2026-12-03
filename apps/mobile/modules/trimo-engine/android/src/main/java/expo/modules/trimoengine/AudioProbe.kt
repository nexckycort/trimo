package expo.modules.trimoengine

import android.content.ContentResolver
import android.content.Context
import android.media.MediaMetadataRetriever
import android.net.Uri

object AudioProbe {
  fun durationUs(context: Context, uri: String): Double {
    val parsed = Uri.parse(uri)
    val retriever = MediaMetadataRetriever()
    try {
      if (parsed.scheme == null || parsed.scheme == ContentResolver.SCHEME_FILE) {
        retriever.setDataSource(parsed.path)
      } else {
        retriever.setDataSource(context, parsed)
      }
      val ms = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull()
        ?: throw IllegalArgumentException("No duration in $uri")
      return ms * 1000.0
    } finally {
      retriever.release()
    }
  }
}
