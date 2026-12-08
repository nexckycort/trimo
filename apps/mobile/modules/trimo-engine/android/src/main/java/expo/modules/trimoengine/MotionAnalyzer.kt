package expo.modules.trimoengine

import android.content.Context
import android.media.Image
import android.media.MediaCodec
import android.media.MediaCodecInfo
import android.media.MediaCodecList
import android.media.MediaExtractor
import android.media.MediaFormat
import android.net.Uri
import android.os.Process
import android.os.SystemClock
import android.util.Log
import expo.modules.kotlin.Promise
import java.io.File

object PreviewPlayback {
  @Volatile
  var playing = false
}

class MotionAnalyzer(
  private val context: Context,
  private val onProgress: (key: String, progress: Double) -> Unit,
) {
  private val lock = Any()
  private var current: MotionJob? = null

  fun analyze(uri: String, key: String, outputUri: String, promise: Promise) {
    val job = MotionJob(uri, key, MediaSize.fileOf(outputUri), promise)
    synchronized(lock) {
      if (current != null) return promise.reject(FAILED, "A motion analysis is already running", null)
      current = job
    }
    Thread({ run(job, outputUri) }, "TrimoMotion").start()
  }

  fun cancel(key: String?) {
    synchronized(lock) { current?.takeIf { key == null || it.key == key }?.cancelled = true }
  }

  fun release() = cancel(null)

  private fun run(job: MotionJob, outputUri: String) {
    Process.setThreadPriority(Process.THREAD_PRIORITY_BACKGROUND)
    val startMs = SystemClock.uptimeMillis()
    val result = runCatching { analyze(job) }
    Log.i(TAG, "${job.key} took ${SystemClock.uptimeMillis() - startMs} ms")
    synchronized(lock) { current = null }
    result
      .onSuccess { json ->
        if (json == null) return@onSuccess job.promise.reject(CANCELLED, "The motion analysis was cancelled", null)
        val temp = File(job.output.parentFile, "${job.output.name}.tmp")
        temp.writeText(json)
        if (!temp.renameTo(job.output)) {
          temp.delete()
          return@onSuccess job.promise.reject(FAILED, "Cannot write the motion track", null)
        }
        onProgress(job.key, 1.0)
        job.promise.resolve(outputUri)
      }
      .onFailure {
        Log.w(TAG, "Motion analysis failed", it)
        job.promise.reject(FAILED, it.message ?: "The motion analysis failed", it)
      }
  }

  private fun analyze(job: MotionJob): String? {
    val extractor = MediaExtractor()
    try {
      extractor.setDataSource(context, Uri.parse(job.uri), null)
      val track = (0 until extractor.trackCount).first {
        extractor.getTrackFormat(it).getString(MediaFormat.KEY_MIME)?.startsWith("video/") == true
      }
      val format = extractor.getTrackFormat(track)
      extractor.selectTrack(track)
      val durationUs = if (format.containsKey(MediaFormat.KEY_DURATION)) format.getLong(MediaFormat.KEY_DURATION) else 0L
      val rotation = if (format.containsKey(MediaFormat.KEY_ROTATION)) Math.floorMod(format.getInteger(MediaFormat.KEY_ROTATION), 360) else 0
      format.setInteger(MediaFormat.KEY_COLOR_FORMAT, MediaCodecInfo.CodecCapabilities.COLOR_FormatYUV420Flexible)
      val codec = openDecoder(format)
      try {
        return decode(job, extractor, codec, rotation, durationUs)
      } finally {
        runCatching { codec.stop() }
        codec.release()
      }
    } finally {
      extractor.release()
    }
  }

  private fun decode(job: MotionJob, extractor: MediaExtractor, codec: MediaCodec, rotation: Int, durationUs: Long): String? {
    val info = MediaCodec.BufferInfo()
    val motion = FloatArray(4)
    var frames: FrameReader? = null
    var inputDone = false
    var lastReportMs = 0L
    while (true) {
      if (job.cancelled) return null
      if (!inputDone) inputDone = queueInputs(extractor, codec)
      val index = codec.dequeueOutputBuffer(info, TIMEOUT_US)
      if (index < 0) continue
      val ended = info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0
      val timeUs = info.presentationTimeUs
      val reader = frames
      val wanted = info.size > 0 && timeUs >= 0 &&
        (reader == null || timeUs >= reader.track.lastTimeUs + MotionTrackBuilder.SAMPLE_INTERVAL_US)
      if (wanted) {
        val image = requireNotNull(codec.getOutputImage(index)) { "The decoder gives no image" }
        val next = reader ?: FrameReader(image, rotation).also { frames = it }
        image.use { next.read(it) }
        next.estimator.estimate(motion)
        next.track.add(timeUs, motion, next.estimator.confidence, next.estimator.cut)
        if (PreviewPlayback.playing) Thread.sleep(PLAYBACK_YIELD_MS)
      }
      codec.releaseOutputBuffer(index, false)
      val nowMs = SystemClock.uptimeMillis()
      if (durationUs > 0 && nowMs - lastReportMs >= PROGRESS_MS) {
        lastReportMs = nowMs
        onProgress(job.key, (timeUs.toDouble() / durationUs).coerceIn(0.0, 0.99))
      }
      if (ended) return requireNotNull(frames) { "The video has no frames" }.track.toJson()
    }
  }

  private fun openDecoder(format: MediaFormat): MediaCodec {
    val mime = requireNotNull(format.getString(MediaFormat.KEY_MIME))
    return runCatching { started(MediaCodec.createDecoderByType(mime), format) }.getOrElse { error ->
      val software = MediaCodecList(MediaCodecList.REGULAR_CODECS).codecInfos.firstOrNull { info ->
        !info.isEncoder && info.supportedTypes.any { it.equals(mime, ignoreCase = true) } &&
          (info.name.startsWith("c2.android.") || info.name.startsWith("OMX.google."))
      } ?: throw error
      started(MediaCodec.createByCodecName(software.name), format)
    }
  }

  private fun started(codec: MediaCodec, format: MediaFormat): MediaCodec {
    try {
      codec.configure(format, null, null, 0)
      codec.start()
      return codec
    } catch (error: Exception) {
      codec.release()
      throw error
    }
  }

  private fun queueInputs(extractor: MediaExtractor, codec: MediaCodec): Boolean {
    while (true) {
      val index = codec.dequeueInputBuffer(0)
      if (index < 0) return false
      val buffer = codec.getInputBuffer(index) ?: return false
      val size = extractor.readSampleData(buffer, 0)
      if (size < 0) {
        codec.queueInputBuffer(index, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
        return true
      }
      codec.queueInputBuffer(index, 0, size, extractor.sampleTime, 0)
      extractor.advance()
    }
  }

  private class FrameReader(first: Image, rotation: Int) {
    private val crop = first.cropRect
    private val scaler = LumaScaler(crop.width(), crop.height(), rotation)
    private var luma = ByteArray(0)
    val estimator = MotionEstimator(scaler.width, scaler.height)
    val track = MotionTrackBuilder(scaler.width, scaler.height)

    fun read(image: Image) {
      val plane = image.planes[0]
      val buffer = plane.buffer
      buffer.rewind()
      if (luma.size < buffer.remaining()) luma = ByteArray(buffer.remaining())
      buffer.get(luma, 0, buffer.remaining())
      val offset = crop.top * plane.rowStride + crop.left * plane.pixelStride
      scaler.scale(luma, offset, plane.rowStride, plane.pixelStride, estimator.frame)
    }
  }

  private class MotionJob(val uri: String, val key: String, val output: File, val promise: Promise) {
    @Volatile
    var cancelled = false
  }

  private companion object {
    const val TAG = "TrimoMotion"
    const val TIMEOUT_US = 10_000L
    const val PROGRESS_MS = 100L
    const val PLAYBACK_YIELD_MS = 12L
    const val FAILED = "ERR_MOTION_FAILED"
    const val CANCELLED = "ERR_MOTION_CANCELLED"
  }
}
