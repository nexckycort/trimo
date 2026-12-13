package expo.modules.trimoengine

import android.content.ContentResolver
import android.content.Context
import android.media.AudioFormat
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.net.Uri
import java.nio.ByteBuffer
import java.nio.ByteOrder

object AudioEnergy {
  private const val TIMEOUT_US = 10_000L
  private const val WINDOWS_PER_SECOND = 100
  private const val SILENT_WINDOW_US = 10_000.0

  fun measure(context: Context, uri: String, startUs: Long, endUs: Long): Map<String, Any> {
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
      } ?: return result(false, SILENT_WINDOW_US, emptyList())
      extractor.selectTrack(track)
      val format = extractor.getTrackFormat(track)
      extractor.seekTo(startUs, MediaExtractor.SEEK_TO_PREVIOUS_SYNC)
      val codec = MediaCodec.createDecoderByType(format.getString(MediaFormat.KEY_MIME)!!)
      try {
        codec.configure(format, null, null, 0)
        codec.start()
        return decode(extractor, codec, format, startUs, endUs)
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
  ): Map<String, Any> {
    val info = MediaCodec.BufferInfo()
    var sampleRate = format.getInteger(MediaFormat.KEY_SAMPLE_RATE)
    var channels = format.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
    var float = false
    val meter = EnergyMeter()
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
        sampleRate = changed.getInteger(MediaFormat.KEY_SAMPLE_RATE)
        channels = changed.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
        float = changed.containsKey(MediaFormat.KEY_PCM_ENCODING) &&
          changed.getInteger(MediaFormat.KEY_PCM_ENCODING) == AudioFormat.ENCODING_PCM_FLOAT
      }
      if (output < 0) continue
      if (info.size > 0) {
        val buffer = codec.getOutputBuffer(output)!!.order(ByteOrder.nativeOrder())
        buffer.position(info.offset)
        buffer.limit(info.offset + info.size)
        feed(meter, buffer, info.presentationTimeUs, startUs, endUs, sampleRate, channels, float)
      }
      codec.releaseOutputBuffer(output, false)
      outputDone = info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0
    }
    return meter.finish()
  }

  private fun feed(
    meter: EnergyMeter,
    buffer: ByteBuffer,
    bufferUs: Long,
    startUs: Long,
    endUs: Long,
    sampleRate: Int,
    channels: Int,
    float: Boolean,
  ) {
    val bytesPerSample = if (float) 4 else 2
    val frames = buffer.remaining() / (bytesPerSample * channels)
    for (frame in 0 until frames) {
      val timeUs = bufferUs + frame * 1_000_000L / sampleRate
      val inside = timeUs in startUs until endUs
      for (channel in 0 until channels) {
        val sample = if (float) buffer.float else buffer.short / 32768f
        if (inside) meter.add(sample, channel, channels, sampleRate)
      }
    }
  }

  private fun result(hasAudio: Boolean, windowUs: Double, energies: List<Double>) =
    mapOf("hasAudio" to hasAudio, "windowUs" to windowUs, "energies" to energies)

  private class EnergyMeter {
    private val energies = ArrayList<Double>()
    private var windowFrames = 0
    private var energy = 0.0
    private var channelCount = 1
    private var rate = 0

    fun add(sample: Float, channel: Int, channels: Int, sampleRate: Int) {
      energy += sample * sample
      if (channel != channels - 1) return
      channelCount = channels
      rate = sampleRate
      if (++windowFrames < sampleRate / WINDOWS_PER_SECOND) return
      close()
    }

    fun finish(): Map<String, Any> {
      if (windowFrames > 0) close()
      val windowUs = if (rate == 0) SILENT_WINDOW_US else (rate / WINDOWS_PER_SECOND) * 1_000_000.0 / rate
      return result(true, windowUs, energies)
    }

    private fun close() {
      energies.add(energy / (windowFrames * channelCount))
      energy = 0.0
      windowFrames = 0
    }
  }
}
