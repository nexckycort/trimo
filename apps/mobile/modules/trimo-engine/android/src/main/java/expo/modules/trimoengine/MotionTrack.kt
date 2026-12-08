package expo.modules.trimoengine

import java.io.File
import java.util.UUID
import kotlin.math.abs
import kotlin.math.roundToLong

class MotionTrackBuilder(private val width: Int, private val height: Int) {
  private var timesUs = LongArray(INITIAL_CAPACITY)
  private var samples = Array(CHANNELS.size) { FloatArray(INITIAL_CAPACITY) }
  private var cuts = BooleanArray(INITIAL_CAPACITY)
  var size = 0
    private set

  val lastTimeUs get() = if (size == 0) Long.MIN_VALUE else timesUs[size - 1]

  fun add(timeUs: Long, motion: FloatArray, confidence: Float, cut: Boolean) {
    if (size == timesUs.size) {
      timesUs = timesUs.copyOf(size * 2)
      samples = Array(CHANNELS.size) { samples[it].copyOf(size * 2) }
      cuts = cuts.copyOf(size * 2)
    }
    timesUs[size] = timeUs
    for (channel in 0 until 4) samples[channel][size] = if (size == 0) IDENTITY[channel] else motion[channel]
    samples[CONFIDENCE][size] = if (size == 0) 1f else confidence
    cuts[size] = size > 0 && cut
    size++
  }

  fun write(output: File) {
    val temp = File(output.parentFile, "${output.name}.${UUID.randomUUID()}.tmp")
    try {
      temp.bufferedWriter().use(::writeTo)
      check(temp.renameTo(output)) { "Cannot write the motion track" }
    } finally {
      temp.delete()
    }
  }

  fun writeTo(json: Appendable) {
    json.append("{\"version\":").append(VERSION.toString())
      .append(",\"width\":").append(width.toString())
      .append(",\"height\":").append(height.toString())
      .append(",\"timesUs\":[")
    for (index in 0 until size) {
      if (index > 0) json.append(',')
      json.append(timesUs[index].toString())
    }
    json.append(']')
    CHANNELS.forEachIndexed { channel, name ->
      json.append(",\"").append(name).append("\":[")
      for (index in 0 until size) {
        if (index > 0) json.append(',')
        appendRounded(json, samples[channel][index])
      }
      json.append(']')
    }
    json.append(",\"cut\":[")
    for (index in 0 until size) {
      if (index > 0) json.append(',')
      json.append(cuts[index].toString())
    }
    json.append("]}")
  }

  private fun appendRounded(json: Appendable, value: Float) {
    val micros = (value * PRECISION).roundToLong()
    if (micros < 0) json.append('-')
    val magnitude = abs(micros)
    json.append((magnitude / PRECISION).toString())
    val fraction = magnitude % PRECISION
    if (fraction == 0L) return
    json.append('.')
    json.append(fraction.toString().padStart(DIGITS, '0').trimEnd('0'))
  }

  companion object {
    const val VERSION = 2
    const val SAMPLE_INTERVAL_US = 15_000L
    private const val INITIAL_CAPACITY = 1024
    private const val PRECISION = 1_000_000L
    private const val DIGITS = 6
    private const val CONFIDENCE = 4
    private val CHANNELS = listOf("dx", "dy", "rotation", "scale", "confidence")
    private val IDENTITY = floatArrayOf(0f, 0f, 0f, 1f)
  }
}
