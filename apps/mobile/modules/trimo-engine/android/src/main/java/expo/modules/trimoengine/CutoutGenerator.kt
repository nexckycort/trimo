package expo.modules.trimoengine

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.net.Uri
import android.os.Handler
import android.os.Looper
import androidx.annotation.OptIn
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.ByteBufferGlEffect
import androidx.media3.effect.Presentation
import androidx.media3.transformer.Composition
import androidx.media3.transformer.DefaultEncoderFactory
import androidx.media3.transformer.EditedMediaItem
import androidx.media3.transformer.EditedMediaItemSequence
import androidx.media3.transformer.Effects
import androidx.media3.transformer.ExportException
import androidx.media3.transformer.ExportResult
import androidx.media3.transformer.ProgressHolder
import androidx.media3.transformer.Transformer
import androidx.media3.transformer.VideoEncoderSettings
import com.google.android.gms.tasks.Tasks
import com.google.mlkit.common.MlKitException
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.segmentation.Segmenter
import expo.modules.kotlin.Promise
import java.io.File
import java.nio.ByteBuffer
import kotlin.concurrent.thread

@OptIn(UnstableApi::class)
class CutoutGenerator(
  private val context: Context,
  private val onProgress: (key: String, progress: Double) -> Unit,
) {
  private val handler = Handler(Looper.getMainLooper())
  private val progressHolder = ProgressHolder()
  private var current: CutoutJob? = null

  private val poll = object : Runnable {
    override fun run() {
      val job = current ?: return
      if (job.transformer?.getProgress(progressHolder) == Transformer.PROGRESS_STATE_AVAILABLE) {
        report(job, progressHolder.progress / 100.0)
      }
      handler.postDelayed(this, POLL_MS)
    }
  }

  fun create(uri: String, isImage: Boolean, inUs: Long, outUs: Long, key: String, outputUri: String, promise: Promise) {
    require(SAFE_KEY.matches(key)) { "Invalid key: $key" }
    val output = MediaSize.fileOf(outputUri)
    handler.post {
      if (output.length() > 0L) return@post promise.resolve(cached(outputUri, output, isImage))
      if (current != null) return@post promise.reject("ERR_CUTOUT_BUSY", "A cutout is already running", null)
      val job = CutoutJob(key, output, outputUri, promise, PersonSegmenter.client(stream = !isImage))
      current = job
      if (isImage) segmentPhoto(job, uri) else segmentVideo(job, uri, inUs, outUs)
    }
  }

  fun cancel() {
    handler.post {
      val job = current ?: return@post
      finish()
      job.transformer?.cancel()
      job.segmenter.close()
      job.temp.delete()
      job.promise.reject("ERR_CUTOUT_CANCELLED", "The cutout was cancelled", null)
    }
  }

  fun release() = cancel()

  private fun segmentVideo(job: CutoutJob, uri: String, inUs: Long, outUs: Long) {
    val source = Uri.parse(uri)
    thread(name = "TrimoCutoutProbe") {
      val shortSide = runCatching { MediaSize.scaledShortSide(context, source, MAX_LONG_SIDE) }.getOrNull()
      handler.post { if (current === job) segmentVideo(job, source, inUs, outUs, shortSide) }
    }
  }

  private fun segmentVideo(job: CutoutJob, source: Uri, inUs: Long, outUs: Long, shortSide: Int?) {
    val clipping = MediaItem.ClippingConfiguration.Builder()
      .setStartPositionUs(inUs)
      .setEndPositionUs(outUs)
      .build()
    val presentation = shortSide?.let { Presentation.createForShortSide(it) }
    val processor = MatteProcessor(job.segmenter)
    val item = EditedMediaItem.Builder(MediaItem.Builder().setUri(source).setClippingConfiguration(clipping).build())
      .setRemoveAudio(true)
      .setEffects(Effects(emptyList(), listOfNotNull(presentation, VerticalFlip(), ByteBufferGlEffect(processor))))
      .build()
    val composition = Composition.Builder(EditedMediaItemSequence.withVideoFrom(listOf(item)))
      .setHdrMode(Composition.HDR_MODE_TONE_MAP_HDR_TO_SDR_USING_OPEN_GL)
      .build()
    val settings = VideoEncoderSettings.Builder()
      .setBitrate(BITRATE)
      .setMaxBFrames(0)
      .setiFrameIntervalSeconds(KEY_FRAME_SECONDS)
      .build()
    val transformer = Transformer.Builder(context)
      .setVideoMimeType(MimeTypes.VIDEO_H264)
      .setPortraitEncodingEnabled(true)
      .setEncoderFactory(DefaultEncoderFactory.Builder(context).setRequestedVideoEncoderSettings(settings).build())
      .setLooper(handler.looper)
      .addListener(object : Transformer.Listener {
        override fun onCompleted(composition: Composition, exportResult: ExportResult) {
          if (current !== job) return
          if (processor.maxCoverage < MIN_COVERAGE) return fail(job, NO_PERSON, "No person was found")
          complete(job, exportResult.width, exportResult.height)
        }

        override fun onError(composition: Composition, exportResult: ExportResult, exportException: ExportException) {
          if (current !== job) return
          fail(job, failureCode(exportException), exportException.withCauses())
        }
      })
      .build()
    job.temp.delete()
    job.transformer = transformer
    transformer.start(composition, job.temp.absolutePath)
    handler.postDelayed(poll, POLL_MS)
  }

  private fun segmentPhoto(job: CutoutJob, uri: String) {
    val decoder = ThumbnailGenerator(context)
    thread(name = "TrimoCutout", priority = Thread.MIN_PRIORITY) {
      val result = runCatching {
        val photo = decoder.decodeImage(Uri.parse(uri), MAX_PHOTO_SIDE)
        val mask = Tasks.await(job.segmenter.process(InputImage.fromBitmap(photo, 0)))
        val luma = ByteBuffer.allocateDirect(mask.width * mask.height)
        val coverage = PersonSegmenter.toLuma(mask, luma)
        photo.recycle()
        if (coverage >= MIN_COVERAGE) writePng(luma, mask.width, mask.height, job.temp)
        Triple(coverage, mask.width, mask.height)
      }
      handler.post {
        if (current !== job) return@post
        result
          .onSuccess { (coverage, width, height) ->
            if (coverage < MIN_COVERAGE) fail(job, NO_PERSON, "No person was found") else complete(job, width, height)
          }
          .onFailure { fail(job, failureCode(it), it.withCauses()) }
      }
    }
  }

  private fun cached(outputUri: String, output: File, isImage: Boolean): Map<String, Any> {
    if (!isImage) return VideoProbe.probe(context, outputUri) + ("uri" to outputUri)
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeFile(output.path, bounds)
    return mapOf("uri" to outputUri, "width" to bounds.outWidth, "height" to bounds.outHeight)
  }

  private fun writePng(luma: ByteBuffer, width: Int, height: Int, file: File) {
    val pixels = IntArray(width * height) { index ->
      val value = luma.get(index).toInt() and 0xff
      Color.rgb(value, value, value)
    }
    val bitmap = Bitmap.createBitmap(pixels, width, height, Bitmap.Config.ARGB_8888)
    file.outputStream().use { bitmap.compress(Bitmap.CompressFormat.PNG, 100, it) }
    bitmap.recycle()
  }

  private fun failureCode(error: Throwable) =
    if (generateSequence(error) { it.cause }.any { it is MlKitException }) UNSUPPORTED else FAILED

  private fun complete(job: CutoutJob, width: Int, height: Int) {
    finish()
    job.segmenter.close()
    if (!job.temp.renameTo(job.output)) {
      job.temp.delete()
      return job.promise.reject(FAILED, "Cannot move the matte", null)
    }
    onProgress(job.key, 1.0)
    job.promise.resolve(mapOf("uri" to job.outputUri, "width" to width, "height" to height))
  }

  private fun fail(job: CutoutJob, code: String, message: String?) {
    finish()
    job.segmenter.close()
    job.temp.delete()
    job.promise.reject(code, message, null)
  }

  private fun finish() {
    current = null
    handler.removeCallbacks(poll)
  }

  private fun report(job: CutoutJob, progress: Double) {
    if (progress <= job.lastProgress) return
    job.lastProgress = progress
    onProgress(job.key, progress)
  }

  private class CutoutJob(
    val key: String,
    val output: File,
    val outputUri: String,
    val promise: Promise,
    val segmenter: Segmenter,
  ) {
    val temp = File(output.parentFile, ".${output.name}.tmp.${output.extension}")
    var transformer: Transformer? = null
    var lastProgress = -1.0
  }

  private companion object {
    const val MAX_LONG_SIDE = 360
    const val MAX_PHOTO_SIDE = 720
    const val BITRATE = 800_000
    const val KEY_FRAME_SECONDS = 8 / 30f
    const val MIN_COVERAGE = 0.01f
    const val POLL_MS = 100L
    const val NO_PERSON = "ERR_CUTOUT_NO_PERSON"
    const val UNSUPPORTED = "ERR_CUTOUT_UNSUPPORTED"
    const val FAILED = "ERR_CUTOUT_FAILED"
    val SAFE_KEY = Regex("[A-Za-z0-9_-]+")
  }
}
