package expo.modules.trimoengine

import android.content.Context
import android.media.MediaCodec
import android.media.MediaCodecList
import android.media.MediaExtractor
import android.media.MediaFormat
import android.net.Uri
import android.os.Process
import android.os.SystemClock
import android.util.Log
import android.view.Surface
import expo.modules.kotlin.Promise
import kotlin.math.atan2
import kotlin.math.hypot

class MotionAnalyzer(
  private val context: Context,
  private val onProgress: (key: String, progress: Double) -> Unit,
) {
  private val lock = Any()
  private var current: MotionJob? = null

  fun analyze(uri: String, key: String, outputUri: String, promise: Promise) {
    val job = MotionJob(uri, key, outputUri, promise)
    synchronized(lock) {
      if (current != null) return promise.reject(FAILED, "A motion analysis is already running", null)
      current = job
    }
    Thread({ run(job) }, "TrimoMotion").start()
  }

  fun cancel(key: String?) {
    synchronized(lock) { current?.takeIf { key == null || it.key == key }?.cancelled = true }
  }

  fun release() = cancel(null)

  private fun run(job: MotionJob) {
    Process.setThreadPriority(Process.THREAD_PRIORITY_BACKGROUND)
    val startMs = SystemClock.uptimeMillis()
    val result = runCatching { analyze(job)?.also { it.write(MediaSize.fileOf(job.outputUri)) } }
    Log.i(TAG, "${job.key} took ${SystemClock.uptimeMillis() - startMs} ms")
    synchronized(lock) { current = null }
    result
      .onSuccess { track ->
        if (track == null) return@onSuccess job.promise.reject(CANCELLED, "The motion analysis was cancelled", null)
        onProgress(job.key, 1.0)
        job.promise.resolve(job.outputUri)
      }
      .onFailure {
        Log.w(TAG, "Motion analysis failed", it)
        job.promise.reject(FAILED, it.message ?: "The motion analysis failed", it)
      }
  }

  private fun analyze(job: MotionJob): MotionTrackBuilder? {
    val extractor = MediaExtractor()
    try {
      extractor.setDataSource(context, Uri.parse(job.uri), null)
      val track = (0 until extractor.trackCount).first {
        extractor.getTrackFormat(it).getString(MediaFormat.KEY_MIME)?.startsWith("video/") == true
      }
      val format = extractor.getTrackFormat(track)
      extractor.selectTrack(track)
      val rotation = if (format.containsKey(MediaFormat.KEY_ROTATION)) Math.floorMod(format.getInteger(MediaFormat.KEY_ROTATION), 360) else 0
      format.setInteger(MediaFormat.KEY_ROTATION, 0)
      val fastest = extractor.getTrackFormat(track).apply {
        setInteger(MediaFormat.KEY_ROTATION, 0)
        setInteger(MediaFormat.KEY_OPERATING_RATE, Short.MAX_VALUE.toInt())
      }
      LumaSurface(format.getInteger(MediaFormat.KEY_WIDTH), format.getInteger(MediaFormat.KEY_HEIGHT), rotation).use { frames ->
        Analysis(job, extractor, frames, format).use { analysis ->
          while (true) {
            if (!awaitExport(job)) return null
            val codec = openDecoder(fastest, format, frames.surface)
            val stop = try {
              analysis.decode(codec)
            } finally {
              runCatching { codec.stop() }
              codec.release()
            }
            when (stop) {
              Stop.ENDED -> return analysis.track.takeIf { it.size > 0 } ?: error("The video has no frames")
              Stop.CANCELLED -> return null
              Stop.PAUSED -> extractor.seekTo(analysis.track.lastTimeUs.coerceAtLeast(0L), MediaExtractor.SEEK_TO_PREVIOUS_SYNC)
            }
          }
        }
      }
    } finally {
      extractor.release()
    }
  }

  private fun awaitExport(job: MotionJob): Boolean {
    while (EngineActivity.exporting && !job.cancelled) Thread.sleep(EXPORT_POLL_MS)
    return !job.cancelled
  }

  private inner class Analysis(val job: MotionJob, val extractor: MediaExtractor, val frames: LumaSurface, format: MediaFormat) : AutoCloseable {
    private val durationUs = if (format.containsKey(MediaFormat.KEY_DURATION)) format.getLong(MediaFormat.KEY_DURATION) else 0L
    private val estimator = NativeMotionEstimator.create(frames.width, frames.height)
    private val result = DoubleArray(6)
    private val motion = FloatArray(4)
    private val info = MediaCodec.BufferInfo()
    private var lastReportMs = 0L
    private var lastDrawnUs = Long.MIN_VALUE
    val track = MotionTrackBuilder(frames.width, frames.height)

    fun decode(codec: MediaCodec): Stop {
      val feeder = Feeder(extractor, codec).apply { start() }
      val stop = try {
        drain(codec, feeder)
      } finally {
        feeder.finish()
      }
      frames.drain()?.let(::measure)
      return stop
    }

    private fun drain(codec: MediaCodec, feeder: Feeder): Stop {
      while (true) {
        if (job.cancelled) return Stop.CANCELLED
        if (EngineActivity.exporting) return Stop.PAUSED
        feeder.failure?.let { throw it }
        val index = codec.dequeueOutputBuffer(info, TIMEOUT_US)
        if (index < 0) continue
        val ended = info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0
        val timeUs = info.presentationTimeUs
        val wanted = info.size > 0 && timeUs >= 0 && timeUs >= lastDrawnUs + MotionTrackBuilder.SAMPLE_INTERVAL_US
        codec.releaseOutputBuffer(index, wanted)
        if (wanted) {
          lastDrawnUs = timeUs
          frames.read(timeUs)?.let(::measure)
          if (EngineActivity.previewPlaying) Thread.sleep(PLAYBACK_YIELD_MS)
        }
        val nowMs = SystemClock.uptimeMillis()
        if (durationUs > 0 && nowMs - lastReportMs >= PROGRESS_MS) {
          lastReportMs = nowMs
          onProgress(job.key, (timeUs.toDouble() / durationUs).coerceIn(0.0, 0.99))
        }
        if (ended) return Stop.ENDED
      }
    }

    private fun measure(frame: LumaFrame) {
      check(NativeMotionEstimator.estimate(estimator, frame.pixels, result)) { "The luma does not fit the motion estimator" }
      motion[0] = result[2].toFloat()
      motion[1] = result[3].toFloat()
      motion[2] = atan2(result[1], result[0]).toFloat()
      motion[3] = hypot(result[0], result[1]).toFloat()
      track.add(frame.timeUs, motion, result[4].toFloat(), result[5] == 1.0)
    }

    override fun close() = NativeMotionEstimator.release(estimator)
  }

  private fun openDecoder(fastest: MediaFormat, format: MediaFormat, surface: Surface): MediaCodec {
    val mime = requireNotNull(format.getString(MediaFormat.KEY_MIME))
    return runCatching { started(MediaCodec.createDecoderByType(mime), fastest, surface) }
      .recoverCatching { started(MediaCodec.createDecoderByType(mime), format, surface) }
      .getOrElse { error ->
        val software = MediaCodecList(MediaCodecList.REGULAR_CODECS).codecInfos.firstOrNull { info ->
          !info.isEncoder && info.supportedTypes.any { it.equals(mime, ignoreCase = true) } &&
            (info.name.startsWith("c2.android.") || info.name.startsWith("OMX.google."))
        } ?: throw error
        started(MediaCodec.createByCodecName(software.name), format, surface)
      }
  }

  private fun started(codec: MediaCodec, format: MediaFormat, surface: Surface): MediaCodec {
    try {
      codec.configure(format, surface, null, 0)
      codec.start()
      return codec
    } catch (error: Exception) {
      codec.release()
      throw error
    }
  }

  private class Feeder(private val extractor: MediaExtractor, private val codec: MediaCodec) : Thread("TrimoMotionFeed") {
    @Volatile
    var failure: Throwable? = null
      private set

    @Volatile
    private var finished = false

    override fun run() {
      Process.setThreadPriority(Process.THREAD_PRIORITY_BACKGROUND)
      runCatching { while (!finished && !fed()) continue }.onFailure { if (!finished) failure = it }
    }

    fun finish() {
      finished = true
      join()
    }

    private fun fed(): Boolean {
      val index = codec.dequeueInputBuffer(TIMEOUT_US)
      if (index < 0) return false
      val buffer = codec.getInputBuffer(index) ?: return false
      val size = extractor.readSampleData(buffer, 0)
      if (size < 0) {
        codec.queueInputBuffer(index, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
        return true
      }
      codec.queueInputBuffer(index, 0, size, extractor.sampleTime, 0)
      extractor.advance()
      return false
    }
  }

  private enum class Stop { ENDED, CANCELLED, PAUSED }

  private class MotionJob(val uri: String, val key: String, val outputUri: String, val promise: Promise) {
    @Volatile
    var cancelled = false
  }

  private companion object {
    const val TAG = "TrimoMotion"
    const val TIMEOUT_US = 10_000L
    const val PROGRESS_MS = 100L
    const val PLAYBACK_YIELD_MS = 12L
    const val EXPORT_POLL_MS = 200L
    const val FAILED = "ERR_MOTION_FAILED"
    const val CANCELLED = "ERR_MOTION_CANCELLED"
  }
}
