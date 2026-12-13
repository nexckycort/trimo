package expo.modules.trimoengine

import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.audio.AudioProcessor.AudioFormat
import androidx.media3.common.audio.AudioProcessor.UnhandledAudioFormatException
import androidx.media3.common.audio.BaseAudioProcessor
import androidx.media3.common.audio.ChannelMixingAudioProcessor
import androidx.media3.common.audio.ChannelMixingMatrix
import androidx.media3.common.audio.SonicAudioProcessor
import androidx.media3.common.util.UnstableApi
import java.nio.ByteBuffer
import java.nio.ByteOrder

interface MixSink {
  fun onFormat(format: AudioFormat) {}

  fun onOutput(samples: ByteBuffer, format: AudioFormat)
}

@OptIn(UnstableApi::class)
class MixTap(private val gain: Float = 1f, private val sink: MixSink? = null) : BaseAudioProcessor() {
  override fun onConfigure(inputAudioFormat: AudioFormat): AudioFormat {
    if (inputAudioFormat.encoding != C.ENCODING_PCM_16BIT && inputAudioFormat.encoding != C.ENCODING_PCM_FLOAT) {
      throw UnhandledAudioFormatException(inputAudioFormat)
    }
    sink?.onFormat(inputAudioFormat)
    return inputAudioFormat
  }

  override fun queueInput(inputBuffer: ByteBuffer) {
    val size = inputBuffer.remaining()
    if (size == 0) return
    val output = replaceOutputBuffer(size).order(ByteOrder.nativeOrder())
    if (gain == 1f) output.put(inputBuffer) else applyGain(inputBuffer, output)
    output.flip()
    sink?.onOutput(output.asReadOnlyBuffer().order(ByteOrder.nativeOrder()), inputAudioFormat)
  }

  private fun applyGain(input: ByteBuffer, output: ByteBuffer) {
    val source = input.order(ByteOrder.nativeOrder())
    if (inputAudioFormat.encoding == C.ENCODING_PCM_FLOAT) {
      while (source.remaining() >= Float.SIZE_BYTES) {
        output.putFloat((source.getFloat() * gain).coerceIn(-1f, 1f))
      }
      return
    }
    while (source.remaining() >= Short.SIZE_BYTES) {
      val scaled = Math.round(source.getShort() * gain)
      output.putShort(scaled.coerceIn(Short.MIN_VALUE.toInt(), Short.MAX_VALUE.toInt()).toShort())
    }
  }
}

@OptIn(UnstableApi::class)
object MixChains {
  const val RATE = 48_000
  const val CHANNELS = 2

  fun stereo48k() = listOf(stereo(), SonicAudioProcessor().apply { setOutputSampleRateHz(RATE) })

  private fun matrix(count: Int) =
    if (count == 1) ChannelMixingMatrix.createForConstantGain(count, CHANNELS)
    else ChannelMixingMatrix.createForConstantPower(count, CHANNELS)

  private fun stereo() = ChannelMixingAudioProcessor().apply {
    (1..8).filter { it != CHANNELS }.forEach { count ->
      runCatching { matrix(count) }.onSuccess(::putChannelMixingMatrix)
    }
  }
}

@OptIn(UnstableApi::class)
class LoudnessSink : MixSink {
  private var meter: LoudnessMeter? = null
  private var channels = 0
  private var floats = FloatArray(0)

  override fun onFormat(format: AudioFormat) {
    channels = format.channelCount
    if (meter == null) meter = LoudnessMeter(MixChains.CHANNELS, format.sampleRate.toDouble())
  }

  override fun onOutput(samples: ByteBuffer, format: AudioFormat) {
    val meter = meter ?: return
    val frames = samples.remaining() / format.bytesPerFrame
    if (floats.size < frames * MixChains.CHANNELS) floats = FloatArray(frames * MixChains.CHANNELS)
    val isFloat = format.encoding == C.ENCODING_PCM_FLOAT
    for (frame in 0 until frames) {
      val left = next(samples, isFloat)
      val right = if (channels == 1) left else next(samples, isFloat)
      repeat(channels - 2) { next(samples, isFloat) }
      floats[frame * 2] = left
      floats[frame * 2 + 1] = right
    }
    meter.add(floats, frames * MixChains.CHANNELS)
  }

  fun reading() = meter?.finish() ?: LoudnessReading(null, null)

  private fun next(samples: ByteBuffer, isFloat: Boolean) =
    if (isFloat) samples.getFloat() else samples.getShort() / SHORT_SCALE

  private companion object {
    const val SHORT_SCALE = 32_768f
  }
}
