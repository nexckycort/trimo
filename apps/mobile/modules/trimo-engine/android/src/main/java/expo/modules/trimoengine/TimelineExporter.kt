package expo.modules.trimoengine

import android.Manifest
import android.app.Activity
import android.content.Context
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.Looper
import android.util.Log
import android.view.WindowManager
import androidx.annotation.OptIn
import androidx.media3.common.MimeTypes
import androidx.media3.common.util.UnstableApi
import androidx.media3.transformer.AudioEncoderSettings
import androidx.media3.transformer.Composition
import androidx.media3.transformer.DefaultEncoderFactory
import androidx.media3.transformer.ExportException
import androidx.media3.transformer.ExportResult
import androidx.media3.transformer.ProgressHolder
import androidx.media3.transformer.Transformer
import androidx.media3.transformer.VideoEncoderSettings
import expo.modules.interfaces.permissions.Permissions
import expo.modules.interfaces.permissions.PermissionsStatus
import expo.modules.kotlin.Promise
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import java.io.File
import kotlin.concurrent.thread

class ExportOptions : Record {
  @Field val width: Int = 0
  @Field val height: Int = 0
  @Field val fps: Int = 30
  @Field val videoBitrate: Int = 0
  @Field val audioBitrate: Int = 128_000
  @Field val videoCodec: String = "h264"
  @Field val audioOnly: Boolean = false
}

@OptIn(UnstableApi::class)
class TimelineExporter(
  private val context: Context,
  private val activity: () -> Activity?,
  private val onProgress: (progress: Double) -> Unit,
) {
  private val main = Handler(Looper.getMainLooper())
  private val handler = Handler(HandlerThread("TrimoExport").apply { start() }.looper)
  private val dir = File(context.cacheDir, "exports")
  private val progressHolder = ProgressHolder()
  private var current: ExportJob? = null

  private val poll = object : Runnable {
    override fun run() {
      val job = current ?: return
      val state = job.transformer.getProgress(progressHolder)
      if (state == Transformer.PROGRESS_STATE_AVAILABLE && progressHolder.progress != job.lastProgress) {
        job.lastProgress = progressHolder.progress
        onProgress(progressHolder.progress / 100.0)
      }
      handler.postDelayed(this, POLL_MS)
    }
  }

  fun export(timelineJson: String, options: ExportOptions, permissions: Permissions?, promise: Promise) {
    handler.post {
      runCatching { prepare(timelineJson, options, permissions, promise) }
        .onFailure { promise.reject("ERR_EXPORT", it.message, it) }
    }
  }

  private fun prepare(timelineJson: String, options: ExportOptions, permissions: Permissions?, promise: Promise) {
    if (current != null) return promise.reject("ERR_EXPORT_BUSY", "An export is already running", null)
    val timeline = try {
      EngineTimeline.parse(timelineJson)
    } catch (error: UnsupportedTimelineException) {
      return promise.reject("ERR_UNSUPPORTED_TIMELINE", error.message, error)
    }
    require(options.width > 0 && options.height > 0) { "Invalid export size ${options.width}x${options.height}" }
    val composition = (
      if (options.audioOnly) AudioOnlyComposition.build(timeline)
      else CompositionFactory.build(Stabilizations.load(timeline), options.width, options.height, options.fps)
    ) ?: return promise.reject("ERR_EXPORT_EMPTY", "The project has no clips to export", null)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) return start(composition, options, promise)
    val permission = Manifest.permission.WRITE_EXTERNAL_STORAGE
    if (permissions == null) return promise.reject("ERR_EXPORT_PERMISSION", "Cannot request storage access", null)
    permissions.askForPermissions({ result ->
      handler.post {
        if (result[permission]?.status == PermissionsStatus.GRANTED) {
          start(composition, options, promise)
        } else {
          promise.reject("ERR_EXPORT_PERMISSION", "Trimo needs storage access to save the video", null)
        }
      }
    }, permission)
  }

  fun cancel() {
    handler.post {
      val job = finish() ?: return@post
      job.promise.reject("ERR_EXPORT_CANCELLED", "The export was cancelled", null)
      runCatching { job.transformer.cancel() }.onFailure { Log.w(TAG, "Cancel failed", it) }
      job.output.delete()
    }
  }

  fun release() {
    cancel()
  }

  private fun start(composition: Composition, options: ExportOptions, promise: Promise) {
    if (current != null) return promise.reject("ERR_EXPORT_BUSY", "An export is already running", null)
    dir.mkdirs()
    dir.listFiles()?.forEach { it.delete() }
    val output = File(dir, "Trimo-${System.currentTimeMillis()}.${if (options.audioOnly) "m4a" else "mp4"}")
    val transformer = buildTransformer(options)
    val job = ExportJob(transformer, output, options.audioOnly, promise)
    transformer.addListener(listenerFor(job))
    current = job
    EngineActivity.exporting = true
    setKeepScreenOn(true)
    onProgress(0.0)
    EngineTrace.begin("export")
    transformer.start(composition, output.absolutePath)
    handler.postDelayed(poll, POLL_MS)
  }

  private fun listenerFor(job: ExportJob) = object : Transformer.Listener {
    override fun onCompleted(composition: Composition, exportResult: ExportResult) {
      if (current !== job) return
      finish()
      onProgress(1.0)
      thread(name = "TrimoExportSave") {
        runCatching {
          if (job.audioOnly) DownloadsSaver.saveAudio(context, job.output) else GallerySaver.saveVideo(context, job.output)
        }
          .onSuccess {
            job.promise.resolve(mapOf("uri" to it.toString(), "fileUri" to Uri.fromFile(job.output).toString()))
          }
          .onFailure { job.promise.reject("ERR_EXPORT_SAVE", it.message, it) }
      }
    }

    override fun onError(composition: Composition, exportResult: ExportResult, exportException: ExportException) {
      if (current !== job) return
      Log.e(TAG, "Export failed: ${exportException.errorCodeName}", exportException)
      finish()
      job.output.delete()
      job.promise.reject("ERR_EXPORT", exportException.message, exportException)
    }
  }

  private fun finish(): ExportJob? {
    val job = current ?: return null
    current = null
    EngineActivity.exporting = false
    EngineTrace.end("export")
    handler.removeCallbacks(poll)
    setKeepScreenOn(false)
    return job
  }

  private fun buildTransformer(options: ExportOptions): Transformer {
    val video = VideoEncoderSettings.Builder()
      .setBitrate(options.videoBitrate.takeIf { it > 0 } ?: VideoEncoderSettings.NO_VALUE)
      .build()
    val audio = AudioEncoderSettings.Builder().setBitrate(options.audioBitrate).build()
    val encoders = DefaultEncoderFactory.Builder(context)
      .setRequestedVideoEncoderSettings(video)
      .setRequestedAudioEncoderSettings(audio)
      .build()
    return Transformer.Builder(context)
      .setVideoMimeType(if (options.videoCodec == "hevc") MimeTypes.VIDEO_H265 else MimeTypes.VIDEO_H264)
      .setAudioMimeType(MimeTypes.AUDIO_AAC)
      .setEncoderFactory(encoders)
      .setLooper(handler.looper)
      .build()
  }

  private fun setKeepScreenOn(enabled: Boolean) {
    main.post {
      val window = activity()?.window ?: return@post
      if (enabled) {
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
      } else {
        window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
      }
    }
  }

  private class ExportJob(
    val transformer: Transformer,
    val output: File,
    val audioOnly: Boolean,
    val promise: Promise,
  ) {
    var lastProgress = -1
  }

  private companion object {
    const val TAG = "TimelineExporter"
    const val POLL_MS = 200L
  }
}
