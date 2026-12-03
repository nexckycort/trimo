package expo.modules.trimoengine

import android.content.ContentResolver
import android.content.Context
import android.media.AudioFormat
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.net.Uri
import java.nio.ByteOrder

object BeatDetector {
  private const val TIMEOUT_US = 10_000L

  fun detect(
    context: Context,
    uri: String,
    startUs: Long,
    endUs: Long,
    onProgress: (Double) -> Unit,
  ): List<Double> {
    val extractor = MediaExtractor()
    try {
      val parsed = Uri.parse(uri)
      if (parsed.scheme == null || parsed.scheme == ContentResolver.SCHEME_FILE) {
        extractor.setDataSource(parsed.path ?: uri)
      } else {
        extractor.setDataSource(context, parsed, null)
      }
      val track = (0 until extractor.trackCount).firstOrNull {
        extractor.getTrackFormat(it).getString(MediaFormat.KEY_MIME)?.startsWith("audio/") == true
      } ?: return emptyList()
      extractor.selectTrack(track)
      val format = extractor.getTrackFormat(track)
      extractor.seekTo(startUs, MediaExtractor.SEEK_TO_PREVIOUS_SYNC)
      val codec = MediaCodec.createDecoderByType(format.getString(MediaFormat.KEY_MIME)!!)
      try {
        codec.configure(format, null, null, 0)
        codec.start()
        return decode(extractor, codec, format, startUs, endUs, onProgress)
      } finally {
        codec.release()
      }
    } finally {
      extractor.release()
    }
  }

  private fun decode(
    extractor: MediaExtractor,
    codec: MediaCodec,
    format: MediaFormat,
    startUs: Long,
    endUs: Long,
    onProgress: (Double) -> Unit,
  ): List<Double> {
    val info = MediaCodec.BufferInfo()
    var pcm = Pcm(format.getInteger(MediaFormat.KEY_SAMPLE_RATE), format.getInteger(MediaFormat.KEY_CHANNEL_COUNT), false)
    val detector = OnsetDetector()
    val spanUs = (endUs - startUs).coerceAtLeast(1L).toDouble()
    var reported = 0.0
    var inputDone = false
    var outputDone = false
    while (!outputDone) {
      if (Thread.currentThread().isInterrupted) throw InterruptedException()
      if (!inputDone) {
        val index = codec.dequeueInputBuffer(TIMEOUT_US)
        if (index >= 0) {
          val size = extractor.readSampleData(codec.getInputBuffer(index)!!, 0)
          if (size < 0 || extractor.sampleTime > endUs) {
            codec.queueInputBuffer(index, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
            inputDone = true
          } else {
            codec.queueInputBuffer(index, 0, size, extractor.sampleTime, 0)
            extractor.advance()
          }
        }
      }
      val output = codec.dequeueOutputBuffer(info, TIMEOUT_US)
      if (output == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
        val changed = codec.outputFormat
        pcm = Pcm(
          changed.getInteger(MediaFormat.KEY_SAMPLE_RATE),
          changed.getInteger(MediaFormat.KEY_CHANNEL_COUNT),
          changed.containsKey(MediaFormat.KEY_PCM_ENCODING) &&
            changed.getInteger(MediaFormat.KEY_PCM_ENCODING) == AudioFormat.ENCODING_PCM_FLOAT,
        )
      }
      if (output < 0) continue
      if (info.size > 0) {
        val buffer = codec.getOutputBuffer(output)!!.order(ByteOrder.nativeOrder())
        buffer.position(info.offset)
        buffer.limit(info.offset + info.size)
        feed(detector, pcm, buffer, info.presentationTimeUs, startUs, endUs)
        val progress = ((info.presentationTimeUs - startUs) / spanUs).coerceIn(0.0, 1.0)
        if (progress - reported >= 0.02) {
          reported = progress
          onProgress(progress)
        }
      }
      codec.releaseOutputBuffer(output, false)
      outputDone = info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0
    }
    return detector.beatsUs
  }

  private fun feed(
    detector: OnsetDetector,
    pcm: Pcm,
    buffer: java.nio.ByteBuffer,
    bufferUs: Long,
    startUs: Long,
    endUs: Long,
  ) {
    val bytesPerSample = if (pcm.float) 4 else 2
    val frames = buffer.remaining() / (bytesPerSample * pcm.channels)
    for (frame in 0 until frames) {
      var sum = 0f
      for (channel in 0 until pcm.channels) {
        sum += if (pcm.float) buffer.float else buffer.short / 32768f
      }
      val timeUs = bufferUs + frame * 1_000_000L / pcm.sampleRate
      if (timeUs in startUs until endUs) detector.add(sum / pcm.channels, timeUs, pcm.sampleRate)
    }
  }

  private data class Pcm(val sampleRate: Int, val channels: Int, val float: Boolean)
}

class OnsetDetector {
  private val history = DoubleArray(HISTORY_WINDOWS)
  private var filled = 0
  private var cursor = 0
  private var windowFrames = 0
  private var windowEnergy = 0.0
  private var windowStartUs = 0L
  private var lastBeatUs = Long.MIN_VALUE / 2
  val beatsUs = ArrayList<Double>()

  fun add(sample: Float, timeUs: Long, sampleRate: Int) {
    if (windowFrames == 0) windowStartUs = timeUs
    windowEnergy += sample * sample
    windowFrames++
    if (windowFrames < sampleRate / WINDOWS_PER_SECOND) return
    val energy = windowEnergy / windowFrames
    windowFrames = 0
    windowEnergy = 0.0
    val average = history.sum() / filled.coerceAtLeast(1)
    if (
      filled >= HISTORY_WINDOWS / 2 &&
      energy > MIN_ENERGY &&
      energy > average * SENSITIVITY &&
      windowStartUs - lastBeatUs >= MIN_GAP_US
    ) {
      lastBeatUs = windowStartUs
      beatsUs.add(windowStartUs.toDouble())
    }
    history[cursor] = energy
    cursor = (cursor + 1) % HISTORY_WINDOWS
    filled = (filled + 1).coerceAtMost(HISTORY_WINDOWS)
  }

  private companion object {
    const val WINDOWS_PER_SECOND = 50
    const val HISTORY_WINDOWS = 50
    const val SENSITIVITY = 1.5
    const val MIN_ENERGY = 2e-4
    const val MIN_GAP_US = 300_000L
  }
}
