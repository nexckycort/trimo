package expo.modules.trimoengine

import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.audio.AudioProcessor.AudioFormat
import androidx.media3.common.audio.AudioProcessor.UnhandledAudioFormatException
import androidx.media3.common.util.UnstableApi
import java.io.Closeable
import java.io.File
import java.io.RandomAccessFile
import java.nio.ByteBuffer
import java.nio.ByteOrder

object WavHeader {
  const val BYTES = 44

  fun bytes(frames: Long, rate: Int, channels: Int): ByteArray {
    val dataBytes = frames * channels * 2
    return ByteBuffer.allocate(BYTES).order(ByteOrder.LITTLE_ENDIAN).apply {
      put("RIFF".toByteArray())
      putInt((36 + dataBytes).toInt())
      put("WAVE".toByteArray())
      put("fmt ".toByteArray())
      putInt(16)
      putShort(1)
      putShort(channels.toShort())
      putInt(rate)
      putInt(rate * channels * 2)
      putShort((channels * 2).toShort())
      putShort(16)
      put("data".toByteArray())
      putInt(dataBytes.toInt())
    }.array()
  }

  fun toInt16(sample: Float): Short {
    val clamped = sample.coerceIn(-1f, 1f)
    return Math.round(if (clamped < 0) clamped * 32_768f else clamped * 32_767f).toShort()
  }
}

@OptIn(UnstableApi::class)
class WavSink(file: File) : MixSink, Closeable {
  private val output = RandomAccessFile(file, "rw")
  private var rate = MixChains.RATE
  private var frames = 0L
  private var closed = false

  init {
    output.setLength(0)
    output.write(ByteArray(WavHeader.BYTES))
  }

  override fun onFormat(format: AudioFormat) {
    if (format.sampleRate != MixChains.RATE || format.channelCount != MixChains.CHANNELS) {
      throw UnhandledAudioFormatException(format)
    }
    rate = format.sampleRate
  }

  override fun onOutput(samples: ByteBuffer, format: AudioFormat) {
    val bytes = if (format.encoding == C.ENCODING_PCM_FLOAT) toPcm16(samples) else ByteArray(samples.remaining()).also { samples.get(it) }
    output.write(bytes)
    frames += bytes.size / (MixChains.CHANNELS * 2)
  }

  override fun close() {
    if (closed) return
    closed = true
    output.seek(0)
    output.write(WavHeader.bytes(frames, rate, MixChains.CHANNELS))
    output.close()
  }

  private fun toPcm16(samples: ByteBuffer): ByteArray {
    val out = ByteBuffer.allocate(samples.remaining() / 2).order(ByteOrder.LITTLE_ENDIAN)
    while (samples.remaining() >= Float.SIZE_BYTES) out.putShort(WavHeader.toInt16(samples.getFloat()))
    return out.array()
  }
}
