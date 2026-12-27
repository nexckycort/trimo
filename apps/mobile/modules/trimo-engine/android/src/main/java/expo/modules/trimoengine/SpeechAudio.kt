package expo.modules.trimoengine

import android.content.Context
import java.nio.ByteBuffer

const val SPEECH_SAMPLE_RATE = 16_000

class SpeechChunk(val samples: ShortArray, val startSample: Long) {
  val startUs: Long get() = startSample * 1_000_000L / SPEECH_SAMPLE_RATE
  val durationUs: Long get() = samples.size * 1_000_000L / SPEECH_SAMPLE_RATE

  fun isSilent(): Boolean {
    val energy = samples.fold(0.0) { sum, sample -> sum + sample.toDouble() * sample }
    return energy / samples.size < SILENCE_ENERGY
  }
}

class SpeechChunker(private val onChunk: (SpeechChunk) -> Unit) {
  private val buffer = ShortArray(MAX_CHUNK_SAMPLES)
  private var size = 0
  private var startSample = 0L

  fun push(sample: Short) {
    buffer[size++] = sample
    if (size == MAX_CHUNK_SAMPLES) emit(quietestCut())
  }

  fun finish() {
    if (size > 0) emit(size)
  }

  private fun emit(count: Int) {
    onChunk(SpeechChunk(buffer.copyOf(count), startSample))
    System.arraycopy(buffer, count, buffer, 0, size - count)
    size -= count
    startSample += count
  }

  private fun quietestCut(): Int {
    var best = size
    var bestEnergy = Long.MAX_VALUE
    var window = MIN_CHUNK_SAMPLES
    while (window + CUT_WINDOW_SAMPLES <= size) {
      var energy = 0L
      for (index in window until window + CUT_WINDOW_SAMPLES) energy += kotlin.math.abs(buffer[index].toInt())
      if (energy < bestEnergy) {
        bestEnergy = energy
        best = window + CUT_WINDOW_SAMPLES / 2
      }
      window += CUT_WINDOW_SAMPLES
    }
    return best
  }

  private companion object {
    const val MAX_CHUNK_SAMPLES = SPEECH_SAMPLE_RATE * 10
    const val MIN_CHUNK_SAMPLES = SPEECH_SAMPLE_RATE * 4
    const val CUT_WINDOW_SAMPLES = SPEECH_SAMPLE_RATE / 50
  }
}

object SpeechAudio {
  fun decode(
    context: Context,
    uri: String,
    inUs: Long,
    outUs: Long,
    isCancelled: () -> Boolean,
    onChunk: (SpeechChunk) -> Unit,
  ) {
    val chunker = SpeechChunker(onChunk)
    val downmixer = Downmixer(inUs, outUs, chunker)
    if (PcmDecoder.decode(context, uri, inUs, outUs, isCancelled, downmixer) && !isCancelled()) {
      chunker.finish()
    }
  }
}

private class Downmixer(
  private val inUs: Long,
  private val outUs: Long,
  private val chunker: SpeechChunker,
) : PcmConsumer {
  private var frame = 0L
  private var nextOutput = 0.0
  private var sum = 0.0
  private var count = 0
  private var last = 0.0

  override fun write(buffer: ByteBuffer, timeUs: Long, pcm: PcmFormat): Boolean {
    val frames = buffer.remaining() / pcm.bytesPerFrame
    val step = pcm.sampleRate.toDouble() / SPEECH_SAMPLE_RATE
    for (index in 0 until frames) {
      val sampleUs = timeUs + index * 1_000_000L / pcm.sampleRate
      if (sampleUs >= outUs) return true
      var mixed = 0.0
      for (channel in 0 until pcm.channels) {
        mixed += if (pcm.float) buffer.getFloat() * 32767.0 else buffer.getShort().toDouble()
      }
      if (sampleUs < inUs) continue
      sum += mixed / pcm.channels
      count++
      while (frame + 1 >= nextOutput) {
        if (count > 0) last = sum / count
        chunker.push(last.coerceIn(-32768.0, 32767.0).toInt().toShort())
        sum = 0.0
        count = 0
        nextOutput += step
      }
      frame++
    }
    return false
  }
}

private const val SILENCE_ENERGY = 40.0 * 40.0
