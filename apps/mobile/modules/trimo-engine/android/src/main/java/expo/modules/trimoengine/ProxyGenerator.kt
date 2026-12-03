package expo.modules.trimoengine

import android.content.ContentResolver
import android.content.Context
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.os.Handler
import android.os.Looper
import androidx.annotation.OptIn
import androidx.media3.common.Effect
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.FrameDropEffect
import androidx.media3.effect.Presentation
import androidx.media3.transformer.Composition
import androidx.media3.transformer.DefaultEncoderFactory
import androidx.media3.transformer.EditedMediaItem
import androidx.media3.transformer.Effects
import androidx.media3.transformer.ExportException
import androidx.media3.transformer.ExportResult
import androidx.media3.transformer.ProgressHolder
import androidx.media3.transformer.Transformer
import androidx.media3.transformer.VideoEncoderSettings
import expo.modules.kotlin.Promise
import java.io.File
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

@OptIn(UnstableApi::class)
class ProxyGenerator(
  private val context: Context,
  private val onProgress: (assetId: String, progress: Double) -> Unit,
) {
  private val handler = Handler(Looper.getMainLooper())
  private val dir = File(context.filesDir, "proxies")
  private val queue = ArrayDeque<ProxyJob>()
  private val progressHolder = ProgressHolder()
  private var current: ProxyJob? = null

  private val listener = object : Transformer.Listener {
    override fun onCompleted(composition: Composition, exportResult: ExportResult) {
      val job = finishCurrent() ?: return
      if (!tempFile(job).renameTo(job.output)) {
        tempFile(job).delete()
        job.reject(IllegalStateException("Cannot move the proxy for ${job.assetId}"))
        return
      }
      onProgress(job.assetId, 1.0)
      job.resolve()
    }

    override fun onError(
      composition: Composition,
      exportResult: ExportResult,
      exportException: ExportException,
    ) {
      val job = finishCurrent() ?: return
      tempFile(job).delete()
      job.reject(exportException)
    }
  }

  private val transformer by lazy {
    val videoSettings = VideoEncoderSettings.Builder()
      .setBitrate(VIDEO_BITRATE)
      .setiFrameIntervalSeconds(I_FRAME_INTERVAL_SECONDS)
      .build()
    Transformer.Builder(context)
      .setVideoMimeType(MimeTypes.VIDEO_H264)
      .setAudioMimeType(MimeTypes.AUDIO_AAC)
      .setEncoderFactory(
        DefaultEncoderFactory.Builder(context).setRequestedVideoEncoderSettings(videoSettings).build(),
      )
      .setLooper(handler.looper)
      .addListener(listener)
      .build()
  }

  private val poll = object : Runnable {
    override fun run() {
      val job = current ?: return
      val state = transformer.getProgress(progressHolder)
      if (state == Transformer.PROGRESS_STATE_AVAILABLE && progressHolder.progress != job.lastProgress) {
        job.lastProgress = progressHolder.progress
        onProgress(job.assetId, progressHolder.progress / 100.0)
      }
      handler.postDelayed(this, POLL_MS)
    }
  }

  fun create(uri: String, assetId: String, promise: Promise) {
    require(ASSET_ID.matches(assetId)) { "Invalid assetId: $assetId" }
    val output = File(dir, "$assetId.mp4")
    if (output.length() > 0L) return promise.resolve(Uri.fromFile(output).toString())
    val job = ProxyJob(uri, assetId, targetShortSide(Uri.parse(uri)), output)
    job.promises += promise
    handler.post { enqueue(job) }
  }

  fun release() {
    handler.post {
      queue.clear()
      val job = current ?: return@post
      current = null
      handler.removeCallbacks(poll)
      transformer.cancel()
      tempFile(job).delete()
    }
  }

  private fun enqueue(job: ProxyJob) {
    val existing = current?.takeIf { it.assetId == job.assetId }
      ?: queue.firstOrNull { it.assetId == job.assetId }
    if (existing != null) {
      existing.promises += job.promises
      return
    }
    queue.addLast(job)
    if (current == null) startNext()
  }

  private fun startNext() {
    val job = queue.removeFirstOrNull() ?: return
    if (job.output.length() > 0L) {
      job.resolve()
      return startNext()
    }
    dir.mkdirs()
    val temp = tempFile(job).apply { delete() }
    val effects = listOfNotNull<Effect>(
      FrameDropEffect.createDefaultFrameDropEffect(MAX_FRAME_RATE),
      job.shortSide?.let { Presentation.createForShortSide(it) },
    )
    val item = EditedMediaItem.Builder(MediaItem.fromUri(job.uri))
      .setEffects(Effects(emptyList(), effects))
      .build()
    current = job
    transformer.start(item, temp.absolutePath)
    handler.postDelayed(poll, POLL_MS)
  }

  private fun finishCurrent(): ProxyJob? {
    val job = current ?: return null
    current = null
    handler.removeCallbacks(poll)
    // Transformer clears its running export only after the listener returns.
    handler.post { startNext() }
    return job
  }

  private fun tempFile(job: ProxyJob) = File(dir, "${job.assetId}.tmp.mp4")

  private fun targetShortSide(uri: Uri): Int? {
    val retriever = MediaMetadataRetriever()
    try {
      if (uri.scheme == null || uri.scheme == ContentResolver.SCHEME_FILE) {
        retriever.setDataSource(uri.path)
      } else {
        retriever.setDataSource(context, uri)
      }
      val width = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH)?.toIntOrNull()
      val height = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT)?.toIntOrNull()
      if (width == null || height == null) return null
      val longSide = max(width, height)
      if (longSide <= MAX_LONG_SIDE) return null
      val shortSide = (min(width, height) * MAX_LONG_SIDE.toFloat() / longSide).roundToInt()
      return (shortSide / 2 * 2).coerceAtLeast(2)
    } finally {
      retriever.release()
    }
  }

  private class ProxyJob(val uri: String, val assetId: String, val shortSide: Int?, val output: File) {
    val promises = mutableListOf<Promise>()
    var lastProgress = -1

    fun resolve() {
      val result = Uri.fromFile(output).toString()
      promises.forEach { it.resolve(result) }
    }

    fun reject(error: Throwable) {
      promises.forEach { it.reject("ERR_PROXY", error.message, error) }
    }
  }

  private companion object {
    const val MAX_LONG_SIDE = 1280
    const val VIDEO_BITRATE = 3_000_000
    const val MAX_FRAME_RATE = 30f
    const val I_FRAME_INTERVAL_SECONDS = 8 / MAX_FRAME_RATE
    const val POLL_MS = 100L
    val ASSET_ID = Regex("[A-Za-z0-9_-]+")
  }
}
