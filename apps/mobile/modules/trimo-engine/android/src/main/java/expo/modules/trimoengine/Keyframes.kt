package expo.modules.trimoengine

import androidx.annotation.OptIn
import androidx.media3.common.OverlaySettings
import androidx.media3.common.util.UnstableApi
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.roundToInt
import kotlin.math.roundToLong

class Keyframes(
  private val offsetsUs: LongArray,
  private val values: FloatArray,
  private val eased: BooleanArray,
  val channels: Int,
) {
  val isEmpty: Boolean get() = offsetsUs.isEmpty()
  val firstUs: Long get() = offsetsUs.first()
  val lastUs: Long get() = offsetsUs.last()

  fun evaluate(offsetUs: Long, out: FloatArray) {
    val last = offsetsUs.size - 1
    var index = 0
    for (candidate in 0..last) if (offsetsUs[candidate] <= offsetUs) index = candidate
    val next = minOf(index + 1, last)
    if (index == next || offsetUs <= offsetsUs[index]) {
      System.arraycopy(values, index * channels, out, 0, channels)
      return
    }
    val linear = (offsetUs - offsetsUs[index]).toFloat() / (offsetsUs[next] - offsetsUs[index])
    val t = if (eased[index]) linear * linear * (3 - 2 * linear) else linear
    for (channel in 0 until channels) {
      val from = values[index * channels + channel]
      val to = values[next * channels + channel]
      out[channel] =
        if (channels == TRANSFORM_CHANNELS && channel == ROTATION) wrapDegrees(from + wrapDegrees(to - from) * t)
        else from + (to - from) * t
    }
  }

  private fun wrapDegrees(degrees: Float): Float = when {
    degrees > 180f -> degrees - 360f
    degrees < -180f -> degrees + 360f
    else -> degrees
  }

  fun max(channel: Int): Float = offsetsUs.indices.maxOf { values[it * channels + channel] }

  companion object {
    private const val TRANSFORM_CHANNELS = 5
    private const val ROTATION = 3

    fun parse(array: JSONArray, read: (JSONObject) -> FloatArray): Keyframes {
      val items = (0 until array.length()).map { array.getJSONObject(it) }
      val rows = items.map(read)
      val channels = rows.firstOrNull()?.size ?: 0
      return Keyframes(
        LongArray(items.size) { items[it].getDouble("offsetUs").toLong() },
        FloatArray(items.size * channels) { rows[it / channels][it % channels] },
        BooleanArray(items.size) { items[it].getString("easing") == "easeInOut" },
        channels,
      )
    }
  }
}

// DefaultVideoCompositor keeps the returned settings with each queued frame, so they must be immutable: one per frame, built ahead.
@OptIn(UnstableApi::class)
class SettingsTrack private constructor(
  private val fromUs: Long,
  private val frameUs: Double,
  private val frames: Array<OverlaySettings>,
) {
  fun at(timeUs: Long): OverlaySettings =
    frames[((timeUs - fromUs) / frameUs).roundToInt().coerceIn(0, frames.size - 1)]

  companion object {
    fun of(
      startUs: Long,
      endUs: Long,
      keyframes: Keyframes,
      fps: Int,
      fixed: FloatArray,
      make: (FloatArray) -> OverlaySettings,
    ): SettingsTrack {
      if (keyframes.isEmpty) return SettingsTrack(startUs, 1.0, arrayOf(make(fixed)))
      val fromUs = (startUs + keyframes.firstUs).coerceIn(startUs, endUs)
      val toUs = (startUs + keyframes.lastUs).coerceIn(startUs, endUs)
      val frameUs = 1_000_000.0 / fps.coerceAtLeast(1)
      val values = FloatArray(keyframes.channels)
      val frames = Array((((toUs - fromUs) / frameUs).toInt() + 2)) { index ->
        keyframes.evaluate(minOf(toUs, fromUs + (index * frameUs).roundToLong()) - startUs, values)
        make(values)
      }
      return SettingsTrack(fromUs, frameUs, frames)
    }

    fun sample(fromUs: Long, toUs: Long, fps: Int, make: (Long) -> OverlaySettings): SettingsTrack {
      val frameUs = 1_000_000.0 / fps.coerceAtLeast(1)
      val frames = Array((((toUs - fromUs) / frameUs).toInt() + 2)) { index ->
        make(minOf(toUs, fromUs + (index * frameUs).roundToLong()))
      }
      return SettingsTrack(fromUs, frameUs, frames)
    }
  }
}
