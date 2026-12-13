package expo.modules.trimoengine

import android.graphics.Bitmap
import android.media.MediaMetadataRetriever
import java.io.File
import java.io.IOException

class GifCancelled : Exception("The export was cancelled")

object GifFrames {
  fun encode(
    video: File,
    width: Int,
    height: Int,
    fps: Int,
    delays: List<Int>,
    output: File,
    spill: File,
    cancelled: () -> Boolean,
    onProgress: (Double) -> Unit,
  ) {
    val retriever = MediaMetadataRetriever()
    try {
      retriever.setDataSource(video.absolutePath)
      val lastUs = (retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull() ?: 0L) * 1000 - 1000
      val pixels = IntArray(width * height)
      GifEncoder(width, height, delays, spill).use { encoder ->
        delays.indices.forEach { index ->
          if (cancelled()) throw GifCancelled()
          val timeUs = (index * 1_000_000L / fps).coerceAtMost(lastUs.coerceAtLeast(0))
          val frame = retriever.getFrameAtTime(timeUs, MediaMetadataRetriever.OPTION_CLOSEST)
          if (frame != null) read(frame, width, height, pixels) else if (index == 0) throw IOException("Could not read the first GIF frame")
          encoder.addFrame(pixels)
          onProgress((index + 1.0) / delays.size)
        }
        output.outputStream().buffered().use { encoder.finish(it) }
      }
    } finally {
      retriever.release()
      spill.delete()
    }
  }

  private fun read(frame: Bitmap, width: Int, height: Int, pixels: IntArray) {
    val fitted = if (frame.width == width && frame.height == height) frame else Bitmap.createScaledBitmap(frame, width, height, true)
    fitted.getPixels(pixels, 0, width, 0, 0, width, height)
    if (fitted !== frame) fitted.recycle()
    frame.recycle()
  }
}
