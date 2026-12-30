package expo.modules.trimoengine

import android.content.Context
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import androidx.annotation.OptIn
import androidx.media3.common.Effect
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.util.Clock
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.FrameDropEffect
import androidx.media3.effect.Presentation
import androidx.media3.transformer.Codec
import androidx.media3.transformer.Composition
import androidx.media3.transformer.DefaultAssetLoaderFactory
import androidx.media3.transformer.DefaultDecoderFactory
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

@OptIn(UnstableApi::class)
class ProxyGenerator(
  private val context: Context,
  private val onProgress: (assetId: String, progress: Double) -> Unit,
) {
  private val handler = Handler(Looper.getMainLooper())
  private val dir = File(context.filesDir, "proxies")
  private val running = LinkedHashMap<String, ProxyJob>()
  private val progressHolder = ProgressHolder()

  private val encoders by lazy {
    val videoSettings = VideoEncoderSettings.Builder()
      .setBitrate(VIDEO_BITRATE)
      .setMaxBFrames(0)
      .setiFrameIntervalSeconds(I_FRAME_INTERVAL_SECONDS)
      .build()
    TruthfulColorEncoderFactory(
      DefaultEncoderFactory.Builder(context).setRequestedVideoEncoderSettings(videoSettings).build(),
    )
  }

  private val poll = object : Runnable {
    override fun run() {
      running.values.forEach { job ->
        val state = job.transformer?.getProgress(progressHolder)
        if (state == Transformer.PROGRESS_STATE_AVAILABLE && progressHolder.progress != job.lastProgress) {
          job.lastProgress = progressHolder.progress
          onProgress(job.assetId, progressHolder.progress / 100.0)
        }
      }
      if (running.isNotEmpty()) handler.postDelayed(this, POLL_MS)
    }
  }

  fun create(uri: String, assetId: String, promise: Promise) {
    require(ASSET_ID.matches(assetId)) { "Invalid assetId: $assetId" }
    val output = File(dir, "$assetId.mp4")
    if (output.length() > 0L) return promise.resolve(Uri.fromFile(output).toString())
    val job = ProxyJob(uri, assetId, MediaSize.scaledShortSide(context, Uri.parse(uri), MAX_LONG_SIDE), output)
    job.promises += promise
    handler.post { enqueue(job) }
  }

  fun release() {
    handler.post {
      val jobs = running.values.toList()
      running.clear()
      handler.removeCallbacksAndMessages(null)
      jobs.forEach { job ->
        job.transformer?.cancel()
        tempFile(job).delete()
      }
      EngineTrace.end("proxy")
    }
  }

  private fun enqueue(job: ProxyJob) {
    val existing = running[job.assetId]
    if (existing != null) {
      existing.promises += job.promises
      return
    }
    if (job.output.length() > 0L) return job.resolve()
    val waitMs = EngineActivity.proxyWindow.remaining(SystemClock.uptimeMillis(), downscaling = job.shortSide != null)
    if (waitMs > 0) {
      handler.postDelayed({ enqueue(job) }, minOf(100L, waitMs))
      return
    }
    dir.mkdirs()
    if (running.isEmpty()) {
      EngineTrace.begin("proxy")
      handler.postDelayed(poll, POLL_MS)
    }
    running[job.assetId] = job
    start(job, fastest = true)
  }

  private fun start(job: ProxyJob, fastest: Boolean) {
    val temp = tempFile(job).apply { delete() }
    try {
      val effects = listOfNotNull<Effect>(
        FrameDropEffect.createDefaultFrameDropEffect(MAX_FRAME_RATE),
        job.shortSide?.let { Presentation.createForShortSide(it) },
      )
      val item = EditedMediaItem.Builder(MediaItem.fromUri(job.uri))
        .setEffects(Effects(emptyList(), effects))
        .build()
      val transformer = buildTransformer(job, fastest)
      job.transformer = transformer
      transformer.start(item, temp.absolutePath)
    } catch (failure: RuntimeException) {
      failed(job, fastest, failure)
    }
  }

  private fun buildTransformer(job: ProxyJob, fastest: Boolean): Transformer {
    val decoders = DefaultDecoderFactory.Builder(context).setEnableDecoderFallback(true).setShouldConfigureOperatingRate(fastest).build()
    return Transformer.Builder(context)
      .setVideoMimeType(MimeTypes.VIDEO_H264)
      .setAudioMimeType(MimeTypes.AUDIO_AAC)
      .setAssetLoaderFactory(DefaultAssetLoaderFactory(context, ProxyDecoders(decoders), Clock.DEFAULT, null))
      .setMaxDelayBetweenMuxerSamplesMs(if (fastest) 10_000L else 30_000L)
      .setEncoderFactory(if (fastest) encoders else object : Codec.EncoderFactory by encoders {
        override fun videoNeedsEncoding() = true
      })
      .setLooper(handler.looper)
      .addListener(object : Transformer.Listener {
        override fun onCompleted(composition: Composition, exportResult: ExportResult) {
          if (job.attempts.accepts(fastest)) completed(job)
        }

        override fun onError(
          composition: Composition,
          exportResult: ExportResult,
          exportException: ExportException,
        ) {
          failed(job, fastest, exportException)
        }
      })
      .build()
  }

  private fun failed(job: ProxyJob, fastest: Boolean, failure: Throwable) {
    if (running[job.assetId] !== job) return
    when (job.attempts.failed(fastest)) {
      ProxyAttempts.Action.IGNORE -> return
      ProxyAttempts.Action.RETRY -> {
        job.transformer = null
        job.lastProgress = -1
        handler.post { if (running[job.assetId] === job) start(job, fastest = false) }
      }
      ProxyAttempts.Action.REJECT -> {
        finish(job)
        tempFile(job).delete()
        job.reject(failure)
      }
    }
  }

  private fun completed(job: ProxyJob) {
    if (running[job.assetId] !== job) return
    finish(job)
    if (!tempFile(job).renameTo(job.output)) {
      tempFile(job).delete()
      job.reject(IllegalStateException("Cannot move the proxy for ${job.assetId}"))
      return
    }
    onProgress(job.assetId, 1.0)
    job.resolve()
  }

  private fun finish(job: ProxyJob) {
    running.remove(job.assetId)
    if (running.isNotEmpty()) return
    EngineTrace.end("proxy")
    handler.removeCallbacks(poll)
  }

  private fun tempFile(job: ProxyJob) = job.temporary

  private class ProxyJob(val uri: String, val assetId: String, val shortSide: Int?, val output: File) {
    val attempts = ProxyAttempts()
    val temporary = File(output.parentFile, ".${java.util.UUID.randomUUID()}.tmp.mp4")
    val promises = mutableListOf<Promise>()
    var transformer: Transformer? = null
    var lastProgress = -1

    fun resolve() {
      val result = Uri.fromFile(output).toString()
      promises.forEach { it.resolve(result) }
    }

    fun reject(error: Throwable) {
      promises.forEach { it.reject("ERR_PROXY", error.withCauses(), error) }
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
