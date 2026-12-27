package expo.modules.trimoengine

import android.content.Context
import java.nio.ByteBuffer

object AudioEnergy {
  private const val WINDOWS_PER_SECOND = 100
  private const val SILENT_WINDOW_US = 10_000.0

  fun measure(context: Context, uri: String, startUs: Long, endUs: Long): Map<String, Any> {
    val meter = EnergyMeter()
    val found = PcmDecoder.decode(context, uri, startUs, endUs) { buffer, timeUs, pcm ->
      feed(meter, buffer, timeUs, startUs, endUs, pcm)
      false
    }
    return if (found) meter.finish() else result(false, SILENT_WINDOW_US, emptyList())
  }

  private fun feed(
    meter: EnergyMeter,
    buffer: ByteBuffer,
    bufferUs: Long,
    startUs: Long,
    endUs: Long,
    pcm: PcmFormat,
  ) {
    val frames = buffer.remaining() / pcm.bytesPerFrame
    for (frame in 0 until frames) {
      val timeUs = bufferUs + frame * 1_000_000L / pcm.sampleRate
      val inside = timeUs in startUs until endUs
      for (channel in 0 until pcm.channels) {
        val sample = if (pcm.float) buffer.float else buffer.short / 32768f
        if (inside) meter.add(sample, channel, pcm.channels, pcm.sampleRate)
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
