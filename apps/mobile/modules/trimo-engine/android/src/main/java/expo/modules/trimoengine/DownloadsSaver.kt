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

object DownloadsSaver {
  private const val FOLDER = "Trimo"
  const val M4A_MIME_TYPE = "audio/mp4"
  const val WAV_MIME_TYPE = "audio/wav"

  fun saveAudio(context: Context, file: File, mimeType: String): Uri =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      saveToMediaStore(context, file, mimeType)
    } else {
      saveToPublicDirectory(context, file, mimeType)
    }

  @RequiresApi(Build.VERSION_CODES.Q)
  private fun saveToMediaStore(context: Context, file: File, mimeType: String): Uri {
    val resolver = context.contentResolver
    val values = ContentValues().apply {
      put(MediaStore.MediaColumns.DISPLAY_NAME, file.name)
      put(MediaStore.MediaColumns.MIME_TYPE, mimeType)
      put(MediaStore.MediaColumns.RELATIVE_PATH, "${Environment.DIRECTORY_DOWNLOADS}/$FOLDER")
      put(MediaStore.MediaColumns.IS_PENDING, 1)
    }
    val collection = MediaStore.Downloads.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
    val uri = resolver.insert(collection, values) ?: throw IOException("Cannot create a download entry")
    try {
      val output = resolver.openOutputStream(uri) ?: throw IOException("Cannot open the download entry")
      output.use { out -> file.inputStream().use { it.copyTo(out) } }
      resolver.update(uri, ContentValues().apply { put(MediaStore.MediaColumns.IS_PENDING, 0) }, null, null)
      return uri
    } catch (error: Exception) {
      resolver.delete(uri, null, null)
      throw error
    }
  }

  @Suppress("DEPRECATION")
  private fun saveToPublicDirectory(context: Context, file: File, mimeType: String): Uri {
    val dir = File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), FOLDER)
    if (!dir.isDirectory && !dir.mkdirs()) throw IOException("Cannot create ${dir.path}")
    val target = File(dir, file.name)
    try {
      file.copyTo(target, overwrite = true)
    } catch (error: Exception) {
      target.delete()
      throw error
    }
    MediaScannerConnection.scanFile(context, arrayOf(target.path), arrayOf(mimeType), null)
    return Uri.fromFile(target)
  }
}
