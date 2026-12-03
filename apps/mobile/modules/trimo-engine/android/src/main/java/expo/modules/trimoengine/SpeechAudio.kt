package expo.modules.trimoengine

import android.content.ContentResolver
import android.content.Context
import android.media.AudioFormat
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.net.Uri
import java.nio.ByteOrder

const val SPEECH_SAMPLE_RATE = 16_000

class SpeechChunk(val samples: ShortArray, val startSample: Long) {
  val startUs: Long get() = startSample * 1_000_000L / SPEECH_SAMPLE_RATE
  val durationUs: Long get() = samples.size * 1_000_000L / SPEECH_SAMPLE_RATE

  fun isSilent(): Boolean {
    if (samples.isEmpty()) return true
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
    val extractor = MediaExtractor()
    val parsed = Uri.parse(uri)
    try {
      if (parsed.scheme == null || parsed.scheme == ContentResolver.SCHEME_FILE) {
        extractor.setDataSource(parsed.path ?: uri)
      } else {
        extractor.setDataSource(context, parsed, null)
      }
      val track = (0 until extractor.trackCount).firstOrNull { index ->
        extractor.getTrackFormat(index).getString(MediaFormat.KEY_MIME)?.startsWith("audio/") == true
      } ?: return
      extractor.selectTrack(track)
      extractor.seekTo(inUs, MediaExtractor.SEEK_TO_PREVIOUS_SYNC)
      val format = extractor.getTrackFormat(track)
      val codec = MediaCodec.createDecoderByType(format.getString(MediaFormat.KEY_MIME)!!)
      try {
        codec.configure(format, null, null, 0)
        codec.start()
        val chunker = SpeechChunker(onChunk)
        pump(extractor, codec, Downmixer(format, inUs, outUs, chunker), outUs, isCancelled)
        if (!isCancelled()) chunker.finish()
      } finally {
        codec.release()
      }
    } finally {
      extractor.release()
    }
  }

  private fun pump(
    extractor: MediaExtractor,
    codec: MediaCodec,
    downmixer: Downmixer,
    outUs: Long,
    isCancelled: () -> Boolean,
  ) {
    val info = MediaCodec.BufferInfo()
    var inputDone = false
    while (!isCancelled()) {
      if (!inputDone) {
        val inputIndex = codec.dequeueInputBuffer(TIMEOUT_US)
        if (inputIndex >= 0) {
          val input = codec.getInputBuffer(inputIndex)!!
          val size = extractor.readSampleData(input, 0)
          if (size < 0 || extractor.sampleTime > outUs) {
            codec.queueInputBuffer(inputIndex, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
            inputDone = true
          } else {
            codec.queueInputBuffer(inputIndex, 0, size, extractor.sampleTime, 0)
            extractor.advance()
          }
        }
      }
      val outputIndex = codec.dequeueOutputBuffer(info, TIMEOUT_US)
      if (outputIndex == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) downmixer.setFormat(codec.outputFormat)
      if (outputIndex < 0) continue
      val output = codec.getOutputBuffer(outputIndex)!!
      output.position(info.offset)
      output.limit(info.offset + info.size)
      val finished = downmixer.write(output.order(ByteOrder.nativeOrder()), info.presentationTimeUs)
      codec.releaseOutputBuffer(outputIndex, false)
      if (finished || info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) return
    }
  }

  private const val TIMEOUT_US = 10_000L
}

private class Downmixer(
  format: MediaFormat,
  private val inUs: Long,
  private val outUs: Long,
  private val chunker: SpeechChunker,
) {
  private var sampleRate = format.getInteger(MediaFormat.KEY_SAMPLE_RATE)
  private var channels = format.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
  private var float = false
  private var frame = 0L
  private var nextOutput = 0.0
  private var sum = 0.0
  private var count = 0
  private var last = 0.0

  fun setFormat(format: MediaFormat) {
    sampleRate = format.getInteger(MediaFormat.KEY_SAMPLE_RATE)
    channels = format.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
    float = format.containsKey(MediaFormat.KEY_PCM_ENCODING) &&
      format.getInteger(MediaFormat.KEY_PCM_ENCODING) == AudioFormat.ENCODING_PCM_FLOAT
  }

  fun write(buffer: java.nio.ByteBuffer, presentationTimeUs: Long): Boolean {
    val bytesPerFrame = channels * if (float) 4 else 2
    val frames = buffer.remaining() / bytesPerFrame
    val step = sampleRate.toDouble() / SPEECH_SAMPLE_RATE
    for (index in 0 until frames) {
      val timeUs = presentationTimeUs + index * 1_000_000L / sampleRate
      if (timeUs >= outUs) return true
      var mixed = 0.0
      for (channel in 0 until channels) {
        mixed += if (float) buffer.getFloat() * 32767.0 else buffer.getShort().toDouble()
      }
      if (timeUs < inUs) continue
      sum += mixed / channels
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
