package expo.modules.trimotransfer

import android.content.ContentResolver
import android.content.Context
import android.net.Uri
import android.provider.OpenableColumns
import java.io.File
import java.io.FileNotFoundException
import java.io.FileOutputStream
import java.io.InputStream

internal class AndroidTransferFiles(private val context: Context) : TransferFiles {
  override fun openInput(uri: String): InputStream {
    val parsed = Uri.parse(uri)
    if (parsed.scheme == null || parsed.scheme == ContentResolver.SCHEME_FILE) {
      return File(parsed.path ?: uri).inputStream()
    }
    return context.contentResolver.openInputStream(parsed) ?: throw FileNotFoundException(uri)
  }

  override fun length(uri: String): Long {
    val parsed = Uri.parse(uri)
    if (parsed.scheme == null || parsed.scheme == ContentResolver.SCHEME_FILE) {
      return File(parsed.path ?: uri).length()
    }
    context.contentResolver.query(parsed, arrayOf(OpenableColumns.SIZE), null, null, null)?.use { cursor ->
      if (cursor.moveToFirst()) {
        val index = cursor.getColumnIndex(OpenableColumns.SIZE)
        if (index >= 0 && !cursor.isNull(index)) return cursor.getLong(index)
      }
    }
    return context.contentResolver.openAssetFileDescriptor(parsed, "r")?.use { it.length }
      ?: AssetFileDescriptorUnknown
  }

  override fun openAppend(uri: String): AppendTarget {
    val parsed = Uri.parse(uri)
    if (parsed.scheme == null || parsed.scheme == ContentResolver.SCHEME_FILE) {
      val file = File(parsed.path ?: uri)
      file.parentFile?.mkdirs()
      val stream = FileOutputStream(file, true)
      return AppendTarget(stream, file.length()) { stream.fd.sync() }
    }
    val currentLength = length(uri).coerceAtLeast(0)
    val stream = context.contentResolver.openOutputStream(parsed, "wa") ?: throw FileNotFoundException(uri)
    return AppendTarget(stream, currentLength) {
      if (stream is FileOutputStream) stream.fd.sync()
    }
  }

  companion object {
    private const val AssetFileDescriptorUnknown = -1L
  }
}
