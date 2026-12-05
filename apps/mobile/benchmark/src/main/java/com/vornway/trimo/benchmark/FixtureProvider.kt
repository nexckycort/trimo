package com.vornway.trimo.benchmark

import android.content.ContentProvider
import android.content.ContentValues
import android.database.MatrixCursor
import android.net.Uri
import android.os.ParcelFileDescriptor
import android.provider.OpenableColumns
import java.io.File

class FixtureProvider : ContentProvider() {
  override fun onCreate() = true

  override fun getType(uri: Uri) = MIME_TYPE

  override fun openFile(uri: Uri, mode: String): ParcelFileDescriptor =
    ParcelFileDescriptor.open(fixture(uri), ParcelFileDescriptor.MODE_READ_ONLY)

  override fun query(
    uri: Uri,
    projection: Array<out String>?,
    selection: String?,
    selectionArgs: Array<out String>?,
    sortOrder: String?,
  ) = MatrixCursor(arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE)).apply {
    addRow(arrayOf(uri.lastPathSegment, fixture(uri).length()))
  }

  override fun insert(uri: Uri, values: ContentValues?) = null

  override fun delete(uri: Uri, selection: String?, selectionArgs: Array<out String>?) = 0

  override fun update(uri: Uri, values: ContentValues?, selection: String?, selectionArgs: Array<out String>?) = 0

  private fun fixture(uri: Uri): File {
    val context = requireNotNull(context)
    val name = requireNotNull(uri.lastPathSegment)
    val file = File(context.cacheDir, name)
    if (file.length() == 0L) {
      context.assets.open(name).use { input -> file.outputStream().use { input.copyTo(it) } }
    }
    return file
  }

  companion object {
    const val MIME_TYPE = "application/vnd.trimo.project"

    fun uriOf(project: String): Uri = Uri.parse("content://com.vornway.trimo.benchmark.fixtures/$project.trimo")
  }
}
