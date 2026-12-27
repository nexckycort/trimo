package expo.modules.trimoengine

import android.content.Context
import java.nio.ByteBuffer

object BeatDetector {
  fun detect(
    context: Context,
    uri: String,
    startUs: Long,
    endUs: Long,
    onProgress: (Double) -> Unit,
  ): List<Double> {
    val detector = OnsetDetector()
    val spanUs = (endUs - startUs).coerceAtLeast(1L).toDouble()
    var reported = 0.0
    PcmDecoder.decode(context, uri, startUs, endUs) { buffer, timeUs, pcm ->
      feed(detector, pcm, buffer, timeUs, startUs, endUs)
      val progress = ((timeUs - startUs) / spanUs).coerceIn(0.0, 1.0)
      if (progress - reported >= 0.02) {
        reported = progress
        onProgress(progress)
      }
      false
    }
    return detector.beatsUs
  }

  private fun feed(
    detector: OnsetDetector,
    pcm: PcmFormat,
    buffer: ByteBuffer,
    bufferUs: Long,
    startUs: Long,
    endUs: Long,
  ) {
    val frames = buffer.remaining() / pcm.bytesPerFrame
    for (frame in 0 until frames) {
      var sum = 0f
      for (channel in 0 until pcm.channels) {
        sum += if (pcm.float) buffer.float else buffer.short / 32768f
      }
      val timeUs = bufferUs + frame * 1_000_000L / pcm.sampleRate
      if (timeUs in startUs until endUs) detector.add(sum / pcm.channels, timeUs, pcm.sampleRate)
    }
  }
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
