package expo.modules.trimoengine

import android.content.Context
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.media.MediaMuxer
import android.net.Uri
import android.os.Handler
import android.os.Looper
import androidx.annotation.OptIn
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.util.UnstableApi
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
import java.nio.ByteBuffer
import kotlin.concurrent.thread

// Media3 can't reverse, so a key-frames-only copy is written backwards and then re-encoded.
@OptIn(UnstableApi::class)
class ReverseGenerator(
  private val context: Context,
  private val onProgress: (key: String, progress: Double) -> Unit,
) {
  private enum class Stage(val from: Double, val to: Double) {
    INTRA(0.0, 0.45),
    REMUX(0.45, 0.55),
    FINAL(0.55, 1.0),
  }

  private val handler = Handler(Looper.getMainLooper())
  private val workDir = File(context.cacheDir, "trimo-reverse")
  private val progressHolder = ProgressHolder()
  private var current: ReverseJob? = null

  private val poll = object : Runnable {
    override fun run() {
      val job = current ?: return
      val transformer = job.transformer
      if (transformer != null &&
        transformer.getProgress(progressHolder) == Transformer.PROGRESS_STATE_AVAILABLE
      ) {
        val stage = job.stage
        report(job, stage.from + (stage.to - stage.from) * progressHolder.progress / 100.0)
      }
      handler.postDelayed(this, POLL_MS)
    }
  }

  fun reverse(uri: String, inUs: Long, outUs: Long, key: String, outputUri: String, promise: Promise) {
    require(SAFE_KEY.matches(key)) { "Invalid key: $key" }
    val output = MediaSize.fileOf(outputUri)
    handler.post {
      if (output.length() > 0L) return@post promise.resolve(outputUri)
      if (current != null) return@post promise.reject("ERR_REVERSE_BUSY", "A reverse is already running", null)
      workDir.mkdirs()
      val job = ReverseJob(uri, inUs, outUs, key, output, outputUri, promise, workDir)
      current = job
      encodeIntra(job)
      handler.postDelayed(poll, POLL_MS)
    }
  }

  fun release() {
    handler.post {
      val job = current ?: return@post
      current = null
      handler.removeCallbacks(poll)
      job.transformer?.cancel()
      job.cleanUp()
    }
  }

  private fun encodeIntra(job: ReverseJob) {
    val source = Uri.parse(job.uri)
    thread(name = "TrimoReverseProbe") {
      val shortSide = runCatching { MediaSize.scaledShortSide(context, source, MAX_LONG_SIDE) }.getOrNull()
      handler.post { if (current === job) encodeIntra(job, source, shortSide) }
    }
  }

  private fun encodeIntra(job: ReverseJob, source: Uri, shortSide: Int?) {
    val clipping = MediaItem.ClippingConfiguration.Builder()
      .setStartPositionUs(job.inUs)
      .setEndPositionUs(job.outUs)
      .build()
    val presentation = shortSide?.let { Presentation.createForShortSide(it) }
    val item = EditedMediaItem.Builder(MediaItem.Builder().setUri(source).setClippingConfiguration(clipping).build())
      .setRemoveAudio(true)
      .setEffects(Effects(emptyList(), listOfNotNull(presentation)))
      .build()
    val settings = VideoEncoderSettings.Builder()
      .setBitrate(INTRA_BITRATE)
      .setMaxBFrames(0)
      .setiFrameIntervalSeconds(0f)
      .build()
    start(job, Stage.INTRA, item, job.intra, settings)
  }

  private fun remux(job: ReverseJob) {
    job.stage = Stage.REMUX
    report(job, Stage.REMUX.from)
    thread(name = "TrimoReverse") {
      val result = runCatching { writeReversed(job.intra, job.reversed) }
      handler.post {
        if (current !== job) return@post
        result.onSuccess { encodeFinal(job) }.onFailure { fail(job, it) }
      }
    }
  }

  private fun encodeFinal(job: ReverseJob) {
    job.intra.delete()
    val item = EditedMediaItem.Builder(MediaItem.fromUri(Uri.fromFile(job.reversed))).build()
    val settings = VideoEncoderSettings.Builder()
      .setBitrate(FINAL_BITRATE)
      .setMaxBFrames(0)
      .setiFrameIntervalSeconds(KEY_FRAME_SECONDS)
      .build()
    start(job, Stage.FINAL, item, job.temp, settings)
  }

  private fun start(job: ReverseJob, stage: Stage, item: EditedMediaItem, file: File, settings: VideoEncoderSettings) {
    file.delete()
    val transformer = Transformer.Builder(context)
      .setVideoMimeType(MimeTypes.VIDEO_H264)
      .setEncoderFactory(
        TruthfulColorEncoderFactory(DefaultEncoderFactory.Builder(context).setRequestedVideoEncoderSettings(settings).build()),
      )
      .setLooper(handler.looper)
      .addListener(object : Transformer.Listener {
        override fun onCompleted(composition: Composition, exportResult: ExportResult) {
          if (current !== job) return
          job.transformer = null
          handler.post { if (stage == Stage.INTRA) remux(job) else complete(job) }
        }

        override fun onError(composition: Composition, exportResult: ExportResult, exportException: ExportException) {
          if (current !== job) return
          job.transformer = null
          fail(job, exportException)
        }
      })
      .build()
    job.stage = stage
    job.transformer = transformer
    transformer.start(item, file.absolutePath)
  }

  private fun complete(job: ReverseJob) {
    if (current !== job) return
    finish()
    if (!job.temp.renameTo(job.output)) {
      job.cleanUp()
      return job.promise.reject("ERR_REVERSE", "Cannot move the reversed video", null)
    }
    job.cleanUp()
    onProgress(job.key, 1.0)
    job.promise.resolve(job.outputUri)
  }

  private fun fail(job: ReverseJob, error: Throwable) {
    if (current !== job) return
    finish()
    job.cleanUp()
    job.promise.reject("ERR_REVERSE", error.withCauses(), error)
  }

  private fun finish() {
    current = null
    handler.removeCallbacks(poll)
  }

  private fun report(job: ReverseJob, progress: Double) {
    if (progress <= job.lastProgress) return
    job.lastProgress = progress
    onProgress(job.key, progress)
  }

  private fun writeReversed(input: File, output: File) {
    val extractor = MediaExtractor()
    try {
      extractor.setDataSource(input.absolutePath)
      val track = (0 until extractor.trackCount).first {
        extractor.getTrackFormat(it).getString(MediaFormat.KEY_MIME)?.startsWith("video/") == true
      }
      extractor.selectTrack(track)
      val format = extractor.getTrackFormat(track)
      val times = generateSequence { extractor.sampleTime.takeIf { it >= 0 } }
        .onEach {
          check(extractor.sampleFlags and MediaExtractor.SAMPLE_FLAG_SYNC != 0) {
            "This device's encoder cannot write key frames only"
          }
          extractor.advance()
        }
        .toList()
        .sorted()
      check(times.isNotEmpty()) { "The clip has no video frames" }
      val width = format.getInteger(MediaFormat.KEY_WIDTH)
      val height = format.getInteger(MediaFormat.KEY_HEIGHT)
      val capacity = if (format.containsKey(MediaFormat.KEY_MAX_INPUT_SIZE)) {
        format.getInteger(MediaFormat.KEY_MAX_INPUT_SIZE)
      } else {
        width * height * 3 / 2
      }
      val buffer = ByteBuffer.allocateDirect(capacity)
      val info = MediaCodec.BufferInfo()
      val muxer = MediaMuxer(output.absolutePath, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4)
      try {
        if (format.containsKey(MediaFormat.KEY_ROTATION)) {
          muxer.setOrientationHint(format.getInteger(MediaFormat.KEY_ROTATION))
        }
        val outputTrack = muxer.addTrack(format)
        muxer.start()
        val lastUs = times.last()
        times.asReversed().forEach { timeUs ->
          extractor.seekTo(timeUs, MediaExtractor.SEEK_TO_CLOSEST_SYNC)
          buffer.clear()
          val size = extractor.readSampleData(buffer, 0)
          check(size >= 0) { "Cannot read the frame at $timeUs" }
          info.set(0, size, lastUs - timeUs, MediaCodec.BUFFER_FLAG_KEY_FRAME)
          muxer.writeSampleData(outputTrack, buffer, info)
        }
        muxer.stop()
      } finally {
        muxer.release()
      }
    } finally {
      extractor.release()
    }
  }

  private class ReverseJob(
    val uri: String,
    val inUs: Long,
    val outUs: Long,
    val key: String,
    val output: File,
    val outputUri: String,
    val promise: Promise,
    workDir: File,
  ) {
    val intra = File(workDir, "$key.intra.mp4")
    val reversed = File(workDir, "$key.reversed.mp4")
    val temp = File(output.parentFile, ".${output.name}.tmp.mp4")
    var stage = Stage.INTRA
    var transformer: Transformer? = null
    var lastProgress = -1.0

    fun cleanUp() {
      intra.delete()
      reversed.delete()
      temp.delete()
    }
  }

  private companion object {
    const val MAX_LONG_SIDE = 1920
    const val INTRA_BITRATE = 30_000_000
    const val FINAL_BITRATE = 12_000_000
    const val KEY_FRAME_SECONDS = 8 / 30f
    const val POLL_MS = 100L
    val SAFE_KEY = Regex("[A-Za-z0-9_-]+")
  }
}
