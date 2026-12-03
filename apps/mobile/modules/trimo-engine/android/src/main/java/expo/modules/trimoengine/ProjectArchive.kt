package expo.modules.trimoengine

import android.content.ContentResolver
import android.content.Context
import android.content.res.AssetFileDescriptor
import android.net.Uri
import android.os.Process
import expo.modules.kotlin.Promise
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import java.io.BufferedInputStream
import java.io.BufferedOutputStream
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.io.InputStream
import java.io.OutputStream
import java.util.zip.Deflater
import java.util.zip.ZipEntry
import java.util.zip.ZipException
import java.util.zip.ZipInputStream
import java.util.zip.ZipOutputStream
import kotlin.concurrent.thread

class ArchiveEntry : Record {
  @Field val path: String = ""
  @Field val uri: String = ""
}

class ArchiveCancelledException : IOException("The archive was cancelled")

class ArchiveSpaceException : IOException("Not enough free space")

class ArchiveInvalidException(message: String) : IOException(message)

class ProjectArchive(
  private val context: Context,
  private val onProgress: (progress: Double) -> Unit,
) {
  @Volatile private var cancelled = false
  @Volatile private var busy = false
  private var lastProgress = -1.0

  fun pack(entries: List<ArchiveEntry>, name: String, promise: Promise) = launch(promise) {
    val dir = File(context.cacheDir, "archives")
    dir.deleteRecursively()
    dir.mkdirs()
    val output = File(dir, "${safeName(name)}.trimo")
    val total = entries.sumOf { length(it.uri).coerceAtLeast(0) }.coerceAtLeast(1)
    if (dir.usableSpace in 0 until total + SPACE_MARGIN) throw ArchiveSpaceException()
    var done = 0L
    try {
      ZipOutputStream(BufferedOutputStream(FileOutputStream(output), BUFFER)).use { zip ->
        entries.forEach { entry ->
          require(isEntryName(entry.path)) { "Invalid archive path ${entry.path}" }
          zip.setLevel(if (entry.path.endsWith(".json")) Deflater.DEFAULT_COMPRESSION else Deflater.NO_COMPRESSION)
          zip.putNextEntry(ZipEntry(entry.path))
          open(entry.uri).use { input -> copy(input, zip) { done += it; report(done.toDouble() / total) } }
          zip.closeEntry()
        }
      }
    } catch (error: Exception) {
      output.delete()
      throw error
    }
    Uri.fromFile(output).toString()
  }

  fun unpack(uri: String, directory: String, promise: Promise) = launch(promise) {
    val target = File(Uri.parse(directory).path ?: directory)
    target.deleteRecursively()
    target.mkdirs()
    val total = length(uri)
    if (total > 0 && target.usableSpace in 0 until total + SPACE_MARGIN) throw ArchiveSpaceException()
    val counter = CountingInputStream(open(uri))
    val extracted = mutableListOf<String>()
    try {
      ZipInputStream(BufferedInputStream(counter, BUFFER)).use { zip ->
        generateSequence { zip.nextEntry }.forEach { entry ->
          if (entry.isDirectory || !isEntryName(entry.name)) return@forEach
          val file = File(target, entry.name)
          if (!file.canonicalPath.startsWith(target.canonicalPath + File.separator)) return@forEach
          file.parentFile?.mkdirs()
          FileOutputStream(file).use { output ->
            copy(zip, output) { if (total > 0) report(counter.count.toDouble() / total) }
          }
          extracted += entry.name
        }
      }
    } catch (error: Exception) {
      target.deleteRecursively()
      throw if (error is ZipException) ArchiveInvalidException(error.message ?: "Invalid archive") else error
    }
    if (extracted.isEmpty()) throw ArchiveInvalidException("The file is not a Trimo project")
    extracted
  }

  fun cancel() {
    cancelled = true
  }

  private fun launch(promise: Promise, work: () -> Any) {
    if (busy) return promise.reject("ERR_ARCHIVE_BUSY", "An archive is already running", null)
    busy = true
    cancelled = false
    lastProgress = -1.0
    thread(name = "TrimoArchive") {
      Process.setThreadPriority(Process.THREAD_PRIORITY_BACKGROUND)
      runCatching { work() }
        .onSuccess { promise.resolve(it) }
        .onFailure { reject(promise, it) }
      busy = false
    }
  }

  private fun reject(promise: Promise, error: Throwable) {
    val code = when {
      error is ArchiveCancelledException -> "ERR_ARCHIVE_CANCELLED"
      error is ArchiveSpaceException || error.message?.contains("ENOSPC") == true -> "ERR_ARCHIVE_NO_SPACE"
      error is ArchiveInvalidException -> "ERR_ARCHIVE_INVALID"
      else -> "ERR_ARCHIVE"
    }
    promise.reject(code, error.message, error)
  }

  private fun report(progress: Double) {
    if (progress - lastProgress < PROGRESS_STEP) return
    lastProgress = progress
    onProgress(progress.coerceIn(0.0, 1.0))
  }

  private fun copy(input: InputStream, output: OutputStream, onChunk: (Int) -> Unit) {
    val buffer = ByteArray(BUFFER)
    while (true) {
      if (cancelled) throw ArchiveCancelledException()
      val read = input.read(buffer)
      if (read < 0) return
      output.write(buffer, 0, read)
      onChunk(read)
    }
  }

  private fun open(uri: String): InputStream {
    val parsed = Uri.parse(uri)
    if (parsed.scheme == null || parsed.scheme == ContentResolver.SCHEME_FILE) return File(parsed.path ?: uri).inputStream()
    return context.contentResolver.openInputStream(parsed) ?: throw IOException("Cannot open $uri")
  }

  private fun length(uri: String): Long {
    val parsed = Uri.parse(uri)
    if (parsed.scheme == null || parsed.scheme == ContentResolver.SCHEME_FILE) return File(parsed.path ?: uri).length()
    return runCatching {
      context.contentResolver.openAssetFileDescriptor(parsed, "r")?.use { it.length }
    }.getOrNull() ?: AssetFileDescriptor.UNKNOWN_LENGTH
  }

  private class CountingInputStream(private val input: InputStream) : InputStream() {
    var count = 0L
      private set

    override fun read(): Int = input.read().also { if (it >= 0) count++ }

    override fun read(buffer: ByteArray, offset: Int, length: Int): Int =
      input.read(buffer, offset, length).also { if (it > 0) count += it }

    override fun close() = input.close()
  }

  companion object {
    private const val BUFFER = 1 shl 16
    private const val PROGRESS_STEP = 0.01
    private const val SPACE_MARGIN = 50L * 1024 * 1024
    private val MEDIA_NAME = Regex("^media/[A-Za-z0-9_-]+(\\.[A-Za-z0-9]{1,8})?$")
    private val LUT_NAME = Regex("^luts/[A-Za-z0-9_-]+\\.cube$")

    fun isEntryName(name: String) =
      name == "manifest.json" || name == "project.json" || MEDIA_NAME.matches(name) || LUT_NAME.matches(name)

    private fun safeName(name: String) =
      name.replace(Regex("[^\\p{L}\\p{N} _-]"), "").trim().take(80).ifEmpty { "Trimo project" }
  }
}
