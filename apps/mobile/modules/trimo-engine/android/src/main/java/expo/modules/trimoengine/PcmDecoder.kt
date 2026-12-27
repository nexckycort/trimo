package expo.modules.trimoengine

import android.content.Context
import android.media.AudioFormat
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.net.Uri
import java.nio.ByteBuffer
import java.nio.ByteOrder

internal class PcmFormat(format: MediaFormat) {
  val sampleRate = format.getInteger(MediaFormat.KEY_SAMPLE_RATE)
  val channels = format.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
  val float = format.containsKey(MediaFormat.KEY_PCM_ENCODING) &&
    format.getInteger(MediaFormat.KEY_PCM_ENCODING) == AudioFormat.ENCODING_PCM_FLOAT
  val bytesPerFrame = channels * if (float) 4 else 2
}

internal fun interface PcmConsumer {
  fun write(buffer: ByteBuffer, timeUs: Long, pcm: PcmFormat): Boolean
}

internal object PcmDecoder {
  fun decode(
    context: Context,
    uri: String,
    inUs: Long,
    outUs: Long,
    isCancelled: () -> Boolean = {
      if (Thread.currentThread().isInterrupted) throw InterruptedException()
      false
    },
    consumer: PcmConsumer,
  ): Boolean {
    val extractor = MediaExtractor()
    try {
      extractor.setDataSource(context, Uri.parse(uri), null)
      val track = (0 until extractor.trackCount).firstOrNull { index ->
        extractor.getTrackFormat(index).getString(MediaFormat.KEY_MIME)?.startsWith("audio/") == true
      } ?: return false
      extractor.selectTrack(track)
      extractor.seekTo(inUs, MediaExtractor.SEEK_TO_PREVIOUS_SYNC)
      val format = extractor.getTrackFormat(track)
      val codec = MediaCodec.createDecoderByType(format.getString(MediaFormat.KEY_MIME)!!)
      try {
        codec.configure(format, null, null, 0)
        codec.start()
        pump(extractor, codec, PcmFormat(format), outUs, isCancelled, consumer)
        return true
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
    initial: PcmFormat,
    outUs: Long,
    isCancelled: () -> Boolean,
    consumer: PcmConsumer,
  ) {
    var pcm = initial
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
      if (outputIndex == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) pcm = PcmFormat(codec.outputFormat)
      if (outputIndex < 0) continue
      val finished = info.size > 0 && codec.getOutputBuffer(outputIndex)!!.let { output ->
        output.position(info.offset)
        output.limit(info.offset + info.size)
        consumer.write(output.order(ByteOrder.nativeOrder()), info.presentationTimeUs, pcm)
      }
      codec.releaseOutputBuffer(outputIndex, false)
      if (finished || info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) return
    }
  }

  private const val TIMEOUT_US = 10_000L
}
