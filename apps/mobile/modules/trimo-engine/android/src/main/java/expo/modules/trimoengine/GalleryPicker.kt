package expo.modules.trimoengine

import android.app.Activity
import android.content.ContentResolver
import android.content.Context
import android.content.Intent
import android.graphics.BitmapFactory
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.webkit.MimeTypeMap
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts.PickMultipleVisualMedia
import androidx.activity.result.contract.ActivityResultContracts.PickVisualMedia
import androidx.exifinterface.media.ExifInterface
import expo.modules.kotlin.activityresult.AppContextActivityResultContract
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import java.io.File
import java.io.IOException
import java.io.Serializable
import java.util.UUID

class PickMediaOptions : Record, Serializable {
  @Field val videosOnly: Boolean = false
  @Field val multiple: Boolean = false
  @Field val limit: Int = 0
  @Field val keepAccess: Boolean = true
  @Field val copyDirectory: String = ""
}

class GalleryContract : AppContextActivityResultContract<PickMediaOptions, List<String>> {
  override fun createIntent(context: Context, input: PickMediaOptions): Intent {
    val request = PickVisualMediaRequest.Builder()
      .setMediaType(if (input.videosOnly) PickVisualMedia.VideoOnly else PickVisualMedia.ImageAndVideo)
      .setOrderedSelection(input.multiple)
      .build()
    if (!input.multiple || input.limit == 1) return PickVisualMedia().createIntent(context, request)
    val contract = if (input.limit > 1) PickMultipleVisualMedia(input.limit) else PickMultipleVisualMedia()
    return contract.createIntent(context, request)
  }

  override fun parseResult(input: PickMediaOptions, resultCode: Int, intent: Intent?): List<String> {
    if (resultCode != Activity.RESULT_OK || intent == null) return emptyList()
    val clip = intent.clipData
    val picked = if (clip == null) listOfNotNull(intent.data) else (0 until clip.itemCount).mapNotNull { clip.getItemAt(it).uri }
    val uris = picked.distinct().map(Uri::toString)
    if (!input.multiple) return uris.take(1)
    return if (input.limit > 0) uris.take(input.limit) else uris
  }
}

class GalleryMedia(private val context: Context) {
  private val resolver: ContentResolver get() = context.contentResolver

  private fun resolveMime(source: Uri): String = mediaMime(
    resolver.getType(source),
    image = {
      val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
      resolver.openInputStream(source)?.use { BitmapFactory.decodeStream(it, null, bounds) }
      bounds.outMimeType
    },
    video = {
      val retriever = MediaMetadataRetriever()
      try {
        retriever.setDataSource(context, source)
        retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_MIMETYPE)
      } finally {
        retriever.release()
      }
    }
  ) ?: throw IOException("Unknown media type")

  fun describe(picked: String, options: PickMediaOptions): Map<String, Any> {
    val source = Uri.parse(picked)
    val mime = resolveMime(source)
    val uri = if (canReference(source, options.keepAccess)) source else Uri.fromFile(copy(source, mime, options.copyDirectory))
    return describeOrDiscard(source, uri, mime)
  }

  // Access to media shared from another app ends with the activity that received it.
  fun importShared(uris: List<String>, copyDirectory: String): List<Map<String, Any>> =
    withMediaCopies { copies ->
      uris.map { shared ->
        val source = Uri.parse(shared)
        val mime = resolveMime(source)
        val target = copy(source, mime, copyDirectory)
        copies.add(target)
        describe(Uri.fromFile(target), mime)
      }
    }

  private fun describeOrDiscard(source: Uri, uri: Uri, mime: String): Map<String, Any> = try {
    describe(uri, mime)
  } catch (failure: Exception) {
    if (uri != source && uri.scheme == "file") uri.path?.let { File(it).delete() }
    throw failure
  }

  private fun describe(uri: Uri, mime: String): Map<String, Any> {
    val image = mime.startsWith("image/")
    return mapOf(
      "uri" to uri.toString(),
      "kind" to if (image) "image" else "video",
      "bytes" to (resolver.openAssetFileDescriptor(uri, "r")?.use { it.length } ?: 0L).coerceAtLeast(0L).toDouble(),
    ) + if (image) imageSize(uri) else VideoProbe.probe(context, uri.toString())
  }

  fun unreadable(uris: List<String>): List<String> = uris.filterNot { uri ->
    runCatching { resolver.openFileDescriptor(Uri.parse(uri), "r")?.use { true } }.getOrNull() ?: false
  }

  fun kept(): List<String> = resolver.persistedUriPermissions.filter { it.isReadPermission }.map { it.uri.toString() }

  fun release(uris: List<String>) = uris.forEach { uri ->
    runCatching { resolver.releasePersistableUriPermission(Uri.parse(uri), Intent.FLAG_GRANT_READ_URI_PERMISSION) }
  }

  // Cloud items download on every read and other pickers' grants may not last, so only on-device picker items are referenced.
  private fun canReference(uri: Uri, keepAccess: Boolean): Boolean {
    if (LOCAL_PROVIDER !in uri.pathSegments) return false
    if (!keepAccess) return true
    return runCatching {
      resolver.takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION)
    }.isSuccess
  }

  private fun copy(source: Uri, mime: String, directory: String): File {
    val extension = MimeTypeMap.getSingleton().getExtensionFromMimeType(mime) ?: if (mime.startsWith("image/")) "jpg" else "mp4"
    val target = File(MediaSize.fileOf(directory).apply { mkdirs() }, "${UUID.randomUUID()}.$extension")
    try {
      val input = resolver.openInputStream(source) ?: throw IOException("Cannot open $source")
      input.use { from -> target.outputStream().use { from.copyTo(it) } }
    } catch (error: Exception) {
      target.delete()
      throw error
    }
    return target
  }

  private fun imageSize(uri: Uri): Map<String, Double> {
    fun open() = resolver.openInputStream(uri) ?: throw IOException("Cannot open $uri")
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    open().use { BitmapFactory.decodeStream(it, null, bounds) }
    val sideways = open().use { ExifInterface(it).rotationDegrees } % 180 != 0
    val (width, height) = if (sideways) bounds.outHeight to bounds.outWidth else bounds.outWidth to bounds.outHeight
    return mapOf("durationUs" to 0.0, "width" to width.toDouble(), "height" to height.toDouble())
  }

  private companion object {
    const val LOCAL_PROVIDER = "com.android.providers.media.photopicker"
  }
}
