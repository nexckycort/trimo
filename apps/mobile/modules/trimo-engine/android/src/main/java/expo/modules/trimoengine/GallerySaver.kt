package expo.modules.trimoengine

import android.content.ContentValues
import android.content.Context
import android.media.MediaScannerConnection
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import androidx.annotation.RequiresApi
import java.io.File
import java.io.IOException

object GallerySaver {
  private const val ALBUM = "Trimo"

  private enum class Media(val mimeType: String, val directory: String) {
    VIDEO("video/mp4", Environment.DIRECTORY_MOVIES),
    GIF("image/gif", Environment.DIRECTORY_PICTURES),
    M4A("audio/mp4", Environment.DIRECTORY_DOWNLOADS),
    WAV("audio/wav", Environment.DIRECTORY_DOWNLOADS),
  }

  fun saveVideo(context: Context, file: File): Uri = save(context, file, Media.VIDEO)

  fun saveGif(context: Context, file: File): Uri = save(context, file, Media.GIF)

  fun saveM4a(context: Context, file: File): Uri = save(context, file, Media.M4A)

  fun saveWav(context: Context, file: File): Uri = save(context, file, Media.WAV)

  private fun save(context: Context, file: File, media: Media): Uri =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      saveToMediaStore(context, file, media)
    } else {
      saveToPublicDirectory(context, file, media)
    }

  @RequiresApi(Build.VERSION_CODES.Q)
  private fun saveToMediaStore(context: Context, file: File, media: Media): Uri {
    val resolver = context.contentResolver
    val values = ContentValues().apply {
      put(MediaStore.MediaColumns.DISPLAY_NAME, file.name)
      put(MediaStore.MediaColumns.MIME_TYPE, media.mimeType)
      put(MediaStore.MediaColumns.RELATIVE_PATH, "${media.directory}/$ALBUM")
      put(MediaStore.MediaColumns.IS_PENDING, 1)
    }
    val collection = when (media) {
      Media.VIDEO -> MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
      Media.M4A, Media.WAV -> MediaStore.Downloads.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
      Media.GIF -> MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
    }
    val uri = resolver.insert(collection, values) ?: throw IOException("Cannot create a media entry")
    try {
      val output = resolver.openOutputStream(uri) ?: throw IOException("Cannot open the media entry")
      output.use { out -> file.inputStream().use { it.copyTo(out) } }
      resolver.update(uri, ContentValues().apply { put(MediaStore.MediaColumns.IS_PENDING, 0) }, null, null)
      return uri
    } catch (error: Exception) {
      resolver.delete(uri, null, null)
      throw error
    }
  }

  @Suppress("DEPRECATION")
  private fun saveToPublicDirectory(context: Context, file: File, media: Media): Uri {
    val dir = File(Environment.getExternalStoragePublicDirectory(media.directory), ALBUM)
    if (!dir.isDirectory && !dir.mkdirs()) throw IOException("Cannot create ${dir.path}")
    val target = File(dir, file.name)
    try {
      file.copyTo(target, overwrite = true)
    } catch (error: Exception) {
      target.delete()
      throw error
    }
    MediaScannerConnection.scanFile(context, arrayOf(target.path), arrayOf(media.mimeType), null)
    return Uri.fromFile(target)
  }
}
