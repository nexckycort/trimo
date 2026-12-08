package expo.modules.trimoengine

import kotlin.math.abs
import kotlin.math.max
import kotlin.math.roundToLong

class LumaScaler(codedWidth: Int, codedHeight: Int, private val rotation: Int) {
  private val factor = (max(codedWidth, codedHeight) + MAX_SIDE - 1) / MAX_SIDE
  private val scaledWidth = codedWidth / factor
  private val scaledHeight = codedHeight / factor
  private val sums = IntArray(scaledWidth)
  val width = if (rotation % 180 == 0) scaledWidth else scaledHeight
  val height = if (rotation % 180 == 0) scaledHeight else scaledWidth

  fun scale(luma: ByteArray, offset: Int, rowStride: Int, pixelStride: Int, out: FloatArray) {
    val area = 1f / (factor * factor)
    for (sy in 0 until scaledHeight) {
      sums.fill(0)
      for (dy in 0 until factor) {
        val row = offset + (sy * factor + dy) * rowStride
        for (sx in 0 until scaledWidth) {
          var sum = 0
          var at = row + sx * factor * pixelStride
          for (dx in 0 until factor) {
            sum += luma[at].toInt() and 0xff
            at += pixelStride
          }
          sums[sx] += sum
        }
      }
      for (sx in 0 until scaledWidth) out[uprightIndex(sx, sy)] = sums[sx] * area
    }
  }

  private fun uprightIndex(sx: Int, sy: Int) = when (rotation) {
    90 -> sx * width + (scaledHeight - 1 - sy)
    180 -> (scaledHeight - 1 - sy) * width + (scaledWidth - 1 - sx)
    270 -> (scaledWidth - 1 - sx) * width + sy
    else -> sy * width + sx
  }

  companion object {
    const val MAX_SIDE = 320
  }
}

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

  fun toJson(): String {
    val json = StringBuilder(64 + size * 64)
    json.append("{\"version\":").append(VERSION)
      .append(",\"width\":").append(width)
      .append(",\"height\":").append(height)
      .append(",\"timesUs\":[")
    for (index in 0 until size) {
      if (index > 0) json.append(',')
      json.append(timesUs[index])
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
      json.append(cuts[index])
    }
    return json.append("]}").toString()
  }

  private fun appendRounded(json: StringBuilder, value: Float) {
    val micros = (value * PRECISION).roundToLong()
    if (micros < 0) json.append('-')
    val magnitude = abs(micros)
    json.append(magnitude / PRECISION)
    val fraction = magnitude % PRECISION
    if (fraction == 0L) return
    json.append('.')
    val digits = fraction.toString().padStart(DIGITS, '0').trimEnd('0')
    json.append(digits)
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
