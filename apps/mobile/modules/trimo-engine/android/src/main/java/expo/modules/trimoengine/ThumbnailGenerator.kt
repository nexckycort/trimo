package expo.modules.trimoengine

import android.content.ContentResolver
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.ImageDecoder
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.os.Build
import android.webkit.MimeTypeMap
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.security.MessageDigest
import kotlin.math.max
import kotlin.math.roundToInt

class ThumbnailGenerator(private val context: Context) {
  private val cacheDir = File(context.cacheDir, "trimo-thumbnails").apply { mkdirs() }

  fun generate(uri: String, timesUs: List<Double>, maxSize: Int): List<String> {
    val size = maxSize.coerceAtLeast(16)
    val parsed = Uri.parse(uri)
    val key = hash(uri)
    return if (isImage(parsed)) {
      val file = File(cacheDir, "$key-image-$size.jpg")
      if (!file.isWritten) writeJpeg(decodeImage(parsed, size), file)
      List(timesUs.size) { Uri.fromFile(file).toString() }
    } else {
      generateVideo(parsed, key, timesUs.map { it.toLong().coerceAtLeast(0L) }, size)
    }
  }

  fun frame(uri: String, timeUs: Long, maxSize: Int, output: File) {
    output.parentFile?.mkdirs()
    writeJpeg(bitmap(uri, timeUs, maxSize), output)
  }

  fun bitmap(uri: String, timeUs: Long, maxSize: Int): Bitmap {
    val parsed = Uri.parse(uri)
    val size = maxSize.coerceAtLeast(16)
    if (isImage(parsed)) return decodeImage(parsed, size)
    val retriever = MediaMetadataRetriever()
    try {
      retriever.setDataSource(context, parsed)
      val (w, h) = videoTargetSize(retriever, size)
      val atUs = timeUs.coerceAtLeast(0L)
      return frameAt(retriever, atUs, w, h, MediaMetadataRetriever.OPTION_CLOSEST)
        ?: frameAt(retriever, atUs, w, h, MediaMetadataRetriever.OPTION_PREVIOUS_SYNC)
        ?: throw IllegalStateException("No frame at $atUs in $uri")
    } finally {
      retriever.release()
    }
  }

  private fun generateVideo(uri: Uri, key: String, timesUs: List<Long>, size: Int): List<String> {
    val files = timesUs.map { File(cacheDir, "$key-$it-$size.jpg") }
    if (files.all { it.isWritten }) return files.map { Uri.fromFile(it).toString() }
    val retriever = MediaMetadataRetriever()
    try {
      retriever.setDataSource(context, uri)
      val (w, h) = videoTargetSize(retriever, size)
      files.zip(timesUs).fold(null as File?) { previous, (file, timeUs) ->
        if (!file.isWritten) {
          val frame = frameAt(retriever, timeUs, w, h, MediaMetadataRetriever.OPTION_CLOSEST_SYNC)
            ?: frameAt(retriever, timeUs, w, h, MediaMetadataRetriever.OPTION_PREVIOUS_SYNC)
          if (frame != null) writeJpeg(frame, file) else previous?.copyTo(file, overwrite = true)
        }
        file.takeIf { it.isWritten } ?: previous
      }
    } finally {
      retriever.release()
    }
    return files.filter { it.isWritten }.map { Uri.fromFile(it).toString() }
  }

  private fun videoTargetSize(retriever: MediaMetadataRetriever, size: Int): Pair<Int, Int> {
    var w = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH)?.toIntOrNull() ?: size
    var h = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT)?.toIntOrNull() ?: size
    val rotation = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION)?.toIntOrNull() ?: 0
    if (rotation == 90 || rotation == 270) w = h.also { h = w }
    return scaleToFit(w, h, size)
  }

  private fun frameAt(retriever: MediaMetadataRetriever, timeUs: Long, w: Int, h: Int, option: Int): Bitmap? {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
      return retriever.getScaledFrameAtTime(timeUs, option, w, h)
    }
    val full = retriever.getFrameAtTime(timeUs, option) ?: return null
    val (sw, sh) = scaleToFit(full.width, full.height, max(w, h))
    if (sw == full.width && sh == full.height) return full
    return Bitmap.createScaledBitmap(full, sw, sh, true).also { full.recycle() }
  }

  fun decodeImage(uri: Uri, size: Int): Bitmap {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      val source = if (uri.scheme == null || uri.scheme == ContentResolver.SCHEME_FILE) {
        ImageDecoder.createSource(File(uri.path!!))
      } else {
        ImageDecoder.createSource(context.contentResolver, uri)
      }
      return ImageDecoder.decodeBitmap(source) { decoder, info, _ ->
        val (w, h) = scaleToFit(info.size.width, info.size.height, size)
        decoder.setTargetSize(w, h)
        decoder.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
      }
    }
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    openStream(uri).use { BitmapFactory.decodeStream(it, null, bounds) }
    var sample = 1
    while (max(bounds.outWidth, bounds.outHeight) / (sample * 2) >= size) sample *= 2
    val options = BitmapFactory.Options().apply { inSampleSize = sample }
    val decoded = openStream(uri).use { BitmapFactory.decodeStream(it, null, options) }
      ?: throw IllegalStateException("Cannot decode image $uri")
    val (w, h) = scaleToFit(decoded.width, decoded.height, size)
    if (w == decoded.width && h == decoded.height) return decoded
    return Bitmap.createScaledBitmap(decoded, w, h, true).also { decoded.recycle() }
  }

  private fun openStream(uri: Uri) =
    if (uri.scheme == null || uri.scheme == ContentResolver.SCHEME_FILE) {
      File(uri.path!!).inputStream()
    } else {
      context.contentResolver.openInputStream(uri)
        ?: throw IllegalStateException("Cannot open $uri")
    }

  fun isImage(uri: Uri): Boolean {
    val mime = if (uri.scheme == ContentResolver.SCHEME_CONTENT) {
      context.contentResolver.getType(uri)
    } else {
      MimeTypeMap.getFileExtensionFromUrl(uri.toString())
        ?.lowercase()
        ?.let { MimeTypeMap.getSingleton().getMimeTypeFromExtension(it) }
    }
    return mime?.startsWith("image/") == true
  }

  fun writeJpeg(bitmap: Bitmap, file: File) {
    try {
      writeThumbnail(file) { bitmap.compress(Bitmap.CompressFormat.JPEG, JPEG_QUALITY, it) }
    } finally {
      bitmap.recycle()
    }
  }

  // Not exists(): a power cut after the rename leaves the file empty, and it would be served forever.
  private val File.isWritten get() = length() > 0

  private fun scaleToFit(width: Int, height: Int, size: Int): Pair<Int, Int> {
    val longest = max(width, height)
    if (longest <= size || longest <= 0) return width.coerceAtLeast(1) to height.coerceAtLeast(1)
    val scale = size.toFloat() / longest
    return (width * scale).roundToInt().coerceAtLeast(1) to (height * scale).roundToInt().coerceAtLeast(1)
  }

  private fun hash(value: String): String =
    MessageDigest.getInstance("SHA-1")
      .digest(value.toByteArray())
      .joinToString("") { "%02x".format(it) }
      .take(20)

  private companion object {
    const val JPEG_QUALITY = 80
  }
}

internal inline fun writeThumbnail(file: File, compress: (FileOutputStream) -> Boolean) {
  val tmp = File(file.parentFile, "${file.name}.tmp")
  try {
    if (!FileOutputStream(tmp).use(compress) || !tmp.renameTo(file)) throw IOException("Cannot write JPEG to $file")
  } catch (error: Exception) {
    tmp.delete()
    throw error
  }
}
