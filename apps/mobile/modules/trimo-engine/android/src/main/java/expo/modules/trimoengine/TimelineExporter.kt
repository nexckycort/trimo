package expo.modules.trimoengine

import android.Manifest
import android.app.Activity
import android.content.Context
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.Looper
import android.os.SystemClock
import android.util.Log
import android.view.WindowManager
import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.MimeTypes
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.DebugTraceUtil
import androidx.media3.transformer.AudioEncoderSettings
import androidx.media3.transformer.Composition
import androidx.media3.transformer.DefaultEncoderFactory
import androidx.media3.transformer.ExperimentalAnalyzerModeFactory
import androidx.media3.transformer.ExportException
import androidx.media3.transformer.ExportResult
import androidx.media3.transformer.ProgressHolder
import androidx.media3.transformer.Transformer
import androidx.media3.transformer.VideoEncoderSettings
import androidx.media3.transformer.exportAssetLoaders
import expo.modules.interfaces.permissions.Permissions
import expo.modules.interfaces.permissions.PermissionsStatus
import expo.modules.kotlin.Promise
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import java.io.File
import kotlin.concurrent.thread
import kotlin.math.pow

class ExportOptions : Record {
  @Field val width: Int = 0
  @Field val height: Int = 0
  @Field val fps: Int = 30
  @Field val videoBitrate: Int = 0
  @Field val audioBitrate: Int = 128_000
  @Field val videoCodec: String = "h264"
  @Field val audioOnly: Boolean = false
  @Field val audioContainer: String = "m4a"
  @Field val gainDb: Double = 0.0
  @Field val gif: Boolean = false
  @Field val gifDelays: List<Int> = emptyList()
}

@OptIn(UnstableApi::class)
class TimelineExporter(
  private val context: Context,
  private val activity: () -> Activity?,
  private val onProgress: (progress: Double) -> Unit,
) {
  private enum class Kind { VIDEO, AUDIO, WAV, GIF, MEASURE }

  private val main = Handler(Looper.getMainLooper())
  private val handler = Handler(HandlerThread("TrimoExport").apply { start() }.looper)
  private val dir = File(context.cacheDir, "exports")
  private val progressHolder = ProgressHolder()
  private var current: ExportJob? = null
  private var restarts = 0

  private val poll = object : Runnable {
    override fun run() {
      val job = current ?: return
      if (job.stall?.isStalled(SystemClock.uptimeMillis()) == true) {
        if (restartIfFrozen(job)) return
        val cause = IllegalStateException("Abort: no output sample written in the last $STALL_MS milliseconds. DebugTrace: ${DebugTraceUtil.generateTraceSummary()}")
        return abort("ERR_EXPORT", IllegalStateException("Muxer error", cause).withCauses())
      }
      val state = job.transformer.getProgress(progressHolder)
      if (state == Transformer.PROGRESS_STATE_AVAILABLE && progressHolder.progress != job.lastProgress) {
        job.lastProgress = progressHolder.progress
        onProgress(job.span * progressHolder.progress / 100.0)
      }
      handler.postDelayed(this, POLL_MS)
    }
  }

  fun export(timelineJson: String, options: ExportOptions, permissions: Permissions?, promise: Promise) {
    handler.post {
      restarts = 0
      start(timelineJson, options, permissions, promise)
    }
  }

  private fun start(timelineJson: String, options: ExportOptions, permissions: Permissions?, promise: Promise) {
    runCatching { prepare(timelineJson, options, permissions, promise) }
      .onFailure { promise.reject("ERR_EXPORT", it.withCauses(), it) }
  }

  fun measureLoudness(timelineJson: String, promise: Promise) {
    handler.post {
      runCatching { prepareMeasure(timelineJson, promise) }
        .onFailure { promise.reject("ERR_EXPORT", it.withCauses(), it) }
    }
  }

  private fun prepareMeasure(timelineJson: String, promise: Promise) {
    if (current != null) return promise.reject("ERR_EXPORT_BUSY", "An export is already running", null)
    val timeline = parse(timelineJson, promise) ?: return
    val sink = LoudnessSink()
    val composition = AudioOnlyComposition.build(timeline, silentUrisOf(timeline), MixChains.stereo48k() + MixTap(1f, sink), forceAudioTrack = true)
      ?: return promise.reject("ERR_EXPORT_EMPTY", "The project has no clips to measure", null)
    cleanDirectory()
    val output = File(dir, "measure.m4a")
    val transformer = ExperimentalAnalyzerModeFactory.buildAnalyzer(
      context,
      Transformer.Builder(context).setLooper(handler.looper).build(),
    )
    begin(composition, ExportJob(transformer, Kind.MEASURE, listOf(output), promise, 1.0) { job ->
      val reading = sink.reading()
      job.files.forEach(File::delete)
      job.promise.resolve(
        mapOf(
          "integratedLufs" to reading.integratedLufs,
          "truePeakDbtp" to reading.truePeakDbtp,
          "loudnessRangeLu" to reading.loudnessRangeLu,
          "momentary" to reading.momentary.toList(),
        ),
      )
    })
  }

  private fun prepare(timelineJson: String, options: ExportOptions, permissions: Permissions?, promise: Promise) {
    if (current != null) return promise.reject("ERR_EXPORT_BUSY", "An export is already running", null)
    val kind = kindOf(options)
    val visual = kind == Kind.VIDEO || kind == Kind.GIF
    val timeline = parse(timelineJson, promise, visual) ?: return
    if (visual) {
      require(options.width > 0 && options.height > 0) { "Invalid export size ${options.width}x${options.height}" }
    }
    val silentUris = if (visual) emptySet() else silentUrisOf(timeline)
    if (!visual && AudioOnlyComposition.isSilent(timeline, silentUris)) {
      return promise.reject("ERR_EXPORT_NO_AUDIO", "The project has no audio to export", null)
    }
    cleanDirectory()
    val stamp = System.currentTimeMillis()
    val gain = 10.0.pow(options.gainDb / 20).toFloat()
    val gainTap = if (gain == 1f) emptyList() else listOf(MixTap(gain))
    val wavFile = File(dir, "Trimo-$stamp.wav")
    val wavSink = if (kind == Kind.WAV) WavSink(wavFile) else null
    val composition = when (kind) {
      Kind.VIDEO -> CompositionFactory.build(Stabilizations.load(timeline), options.width, options.height, options.fps, gainTap)
      Kind.GIF -> CompositionFactory.build(Stabilizations.load(timeline), options.width, options.height, options.fps)
      Kind.AUDIO -> AudioOnlyComposition.build(timeline, silentUris, gainTap)
      else -> AudioOnlyComposition.build(timeline, silentUris, MixChains.stereo48k() + MixTap(gain, wavSink))
    } ?: return promise.reject("ERR_EXPORT_EMPTY", "The project has no clips to export", null).also { wavSink?.close() }
    val encoded = File(dir, "Trimo-$stamp.${if (kind == Kind.VIDEO || kind == Kind.GIF) "mp4" else "m4a"}")
    val files = listOfNotNull(encoded, if (kind == Kind.WAV) wavFile else null, if (kind == Kind.GIF) File(dir, "Trimo-$stamp.gif") else null)
    val stall = ExportStall(STALL_MS)
    val job = ExportJob(
      buildTransformer(if (kind == Kind.GIF) gifBitrate(options) else options.videoBitrate, options.audioBitrate, options.videoCodec, stall),
      kind,
      files,
      promise,
      if (kind == Kind.GIF) GIF_ENCODE_SHARE else 1.0,
      wavSink,
      stall,
      restart = { start(timelineJson, options, permissions, promise) },
    ) { job -> complete(job, options) }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) return begin(composition, job)
    val permission = Manifest.permission.WRITE_EXTERNAL_STORAGE
    if (permissions == null) return promise.reject("ERR_EXPORT_PERMISSION", "Cannot request storage access", null)
    permissions.askForPermissions({ result ->
      handler.post {
        if (result[permission]?.status == PermissionsStatus.GRANTED) {
          begin(composition, job)
        } else {
          promise.reject("ERR_EXPORT_PERMISSION", "Trimo needs storage access to save the file", null)
        }
      }
    }, permission)
  }

  fun cancel() {
    handler.post { abort("ERR_EXPORT_CANCELLED", "The export was cancelled") }
  }

  private fun abort(code: String, message: String) {
    val job = finish() ?: return
    job.promise.reject(code, message, null)
    release(job)
  }

  private fun release(job: ExportJob) {
    job.cancelled = true
    runCatching { job.transformer.cancel() }.onFailure { Log.w(TAG, "Cancel failed", it) }
    job.discard()
  }

  // Frames the decoder hands over while the app is frozen are lost, so an export can wait for them forever.
  private fun restartIfFrozen(job: ExportJob): Boolean {
    if (job.stall?.wasFrozen(SystemClock.uptimeMillis()) != true || restarts == MAX_RESTARTS) return false
    restarts++
    Log.w(TAG, "Restarting an export broken by a freeze")
    finish()
    release(job)
    job.restart()
    return true
  }

  private fun parse(timelineJson: String, promise: Promise, visualExport: Boolean = false): EngineTimeline? =
    try {
      EngineTimeline.parse(timelineJson, visualExport)
    } catch (error: UnsupportedTimelineException) {
      promise.reject("ERR_UNSUPPORTED_TIMELINE", error.message, error)
      null
    }

  private fun silentUrisOf(timeline: EngineTimeline) =
    ExportCapabilities.silentUris(context, AudioOnlyComposition.videoUris(timeline))

  private fun kindOf(options: ExportOptions) = when {
    options.gif -> Kind.GIF
    options.audioOnly && options.audioContainer == "wav" -> Kind.WAV
    options.audioOnly -> Kind.AUDIO
    else -> Kind.VIDEO
  }

  private fun cleanDirectory() {
    dir.mkdirs()
    dir.listFiles()?.forEach { it.delete() }
  }

  private fun begin(composition: Composition, job: ExportJob) {
    if (current != null) return job.promise.reject("ERR_EXPORT_BUSY", "An export is already running", null)
    job.transformer.addListener(listenerFor(job))
    current = job
    EngineActivity.exporting = true
    setKeepScreenOn(true)
    onProgress(0.0)
    EngineTrace.begin("export")
    job.transformer.start(composition, job.files.first().absolutePath)
    handler.postDelayed(poll, POLL_MS)
  }

  private fun listenerFor(job: ExportJob) = object : Transformer.Listener {
    override fun onCompleted(composition: Composition, exportResult: ExportResult) {
      if (current !== job) return
      handler.removeCallbacks(poll)
      onProgress(job.span)
      if (job.kind == Kind.GIF) return job.onCompleted(job)
      finish()
      job.onCompleted(job)
    }

    override fun onError(composition: Composition, exportResult: ExportResult, exportException: ExportException) {
      if (current !== job || restartIfFrozen(job)) return
      Log.e(TAG, "Export failed: ${exportException.errorCodeName}", exportException)
      finish()
      job.discard()
      job.promise.reject(failureCode(exportException), exportException.withCauses(), exportException)
    }
  }

  private fun failureCode(error: ExportException): String {
    val codec = error.codecInfo ?: return "ERR_EXPORT"
    if (codec.isVideo) return "ERR_VIDEO_CODEC"
    if (codec.isDecoder && codec.configurationFormat.contains(MimeTypes.AUDIO_AAC)) return "ERR_AAC_DECODER"
    return "ERR_EXPORT"
  }

  private fun complete(job: ExportJob, options: ExportOptions) {
    val encoded = job.files.first()
    when (job.kind) {
      Kind.VIDEO -> save(job, encoded) { GallerySaver.saveVideo(context, encoded) }
      Kind.AUDIO -> save(job, encoded) { GallerySaver.saveM4a(context, encoded) }
      Kind.WAV -> {
        job.wav?.close()
        val wav = job.files[1]
        encoded.delete()
        save(job, wav) { GallerySaver.saveWav(context, wav) }
      }
      else -> encodeGif(job, options)
    }
  }

  private fun save(job: ExportJob, file: File, saver: () -> Uri) {
    thread(name = "TrimoExportSave") {
      runCatching(saver)
        .onSuccess { job.promise.resolve(mapOf("uri" to it.toString(), "fileUri" to Uri.fromFile(file).toString())) }
        .onFailure { job.promise.reject("ERR_EXPORT_SAVE", it.withCauses(), it) }
    }
  }

  private fun encodeGif(job: ExportJob, options: ExportOptions) {
    val gif = job.files.last()
    thread(name = "TrimoGif") {
      val outcome = runCatching {
        GifFrames.encode(
          job.files.first(),
          options.width,
          options.height,
          options.fps,
          options.gifDelays,
          gif,
          File(dir, "gif-frames.tmp"),
          { job.cancelled },
          { onProgress(GIF_ENCODE_SHARE + (1 - GIF_ENCODE_SHARE) * it) },
        )
        if (job.cancelled) throw GifCancelled()
        GallerySaver.saveGif(context, gif)
      }
      handler.post {
        if (current !== job) return@post
        finish()
        outcome
          .onSuccess {
            onProgress(1.0)
            job.promise.resolve(mapOf("uri" to it.toString(), "fileUri" to Uri.fromFile(gif).toString()))
          }
          .onFailure {
            job.discard()
            job.promise.reject("ERR_EXPORT", it.withCauses(), it)
          }
      }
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

  private fun gifBitrate(options: ExportOptions) =
    maxOf(GIF_MIN_BITRATE.toLong(), (options.width.toLong() * options.height * options.fps * GIF_BITS_PER_PIXEL).toLong()).toInt()

  private fun buildTransformer(videoBitrate: Int, audioBitrate: Int, videoCodec: String, stall: ExportStall): Transformer {
    val video = VideoEncoderSettings.Builder()
      .setBitrate(videoBitrate.takeIf { it > 0 } ?: VideoEncoderSettings.NO_VALUE)
      .build()
    val audio = if (audioBitrate == 0) AudioEncoderSettings.DEFAULT
      else AudioEncoderSettings.Builder().setBitrate(audioBitrate).build()
    val encoders = DefaultEncoderFactory.Builder(context)
      .setRequestedVideoEncoderSettings(video)
      .setRequestedAudioEncoderSettings(audio)
      .build()
    return Transformer.Builder(context)
      .setAssetLoaderFactory(exportAssetLoaders(context))
      .setVideoMimeType(if (videoCodec == "hevc") MimeTypes.VIDEO_H265 else MimeTypes.VIDEO_H264)
      .setAudioMimeType(MimeTypes.AUDIO_AAC)
      .setEncoderFactory(TruthfulColorEncoderFactory(encoders))
      .setMuxerFactory(ExportMuxerFactory(stall::sampleWritten))
      // Media3 counts the time the app was frozen in the background as a stall; ExportStall doesn't.
      .setMaxDelayBetweenMuxerSamplesMs(C.TIME_UNSET)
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
    val kind: Kind,
    val files: List<File>,
    val promise: Promise,
    val span: Double,
    val wav: WavSink? = null,
    val stall: ExportStall? = null,
    val restart: () -> Unit = {},
    val onCompleted: (ExportJob) -> Unit,
  ) {
    var lastProgress = -1

    @Volatile
    var cancelled = false

    fun discard() {
      wav?.close()
      files.forEach(File::delete)
    }
  }

  private companion object {
    const val TAG = "TimelineExporter"
    const val POLL_MS = 200L
    const val MAX_RESTARTS = 5
    val STALL_MS = Transformer.DEFAULT_MAX_DELAY_BETWEEN_MUXER_SAMPLES_MS
    const val GIF_ENCODE_SHARE = 0.5
    const val GIF_MIN_BITRATE = 2_000_000
    const val GIF_BITS_PER_PIXEL = 0.3
  }
}
