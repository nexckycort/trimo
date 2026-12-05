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
  private val easings: Array<String>,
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
    val t = ease(easings[index], linear)
    for (channel in 0 until channels) {
      val from = values[index * channels + channel]
      val to = values[next * channels + channel]
      out[channel] =
        if (channels == TRANSFORM_CHANNELS && channel == ROTATION) wrapDegrees(from + wrapDegrees(to - from) * t)
        else from + (to - from) * t
    }
  }

  private fun ease(easing: String, t: Float): Float = when (easing) {
    "hold" -> 0f
    "easeIn" -> t * t * t
    "easeOut" -> 1 - (1 - t) * (1 - t) * (1 - t)
    "easeInOut" -> t * t * (3 - 2 * t)
    else -> t
  }

  private fun wrapDegrees(degrees: Float): Float = when {
    degrees > 180f -> degrees - 360f
    degrees < -180f -> degrees + 360f
    else -> degrees
  }

  fun max(channel: Int): Float = offsetsUs.indices.maxOf { values[it * channels + channel] }

  override fun equals(other: Any?) =
    other is Keyframes &&
      channels == other.channels &&
      offsetsUs.contentEquals(other.offsetsUs) &&
      values.contentEquals(other.values) &&
      easings.contentEquals(other.easings)

  override fun hashCode() = 31 * offsetsUs.contentHashCode() + values.contentHashCode()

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
        Array(items.size) { items[it].getString("easing") },
        channels,
      )
    }
  }
}

// DefaultVideoCompositor keeps the returned settings with each queued frame, so they must be immutable: one per frame, built ahead.
@OptIn(UnstableApi::class)
class SettingsTrack private constructor(private val pieces: Array<Piece>) {
  private class Piece(val fromUs: Long, val frameUs: Double, val frames: Array<OverlaySettings>)

  fun at(timeUs: Long): OverlaySettings {
    var index = pieces.size - 1
    while (index > 0 && pieces[index].fromUs > timeUs) index--
    val piece = pieces[index]
    return piece.frames[((timeUs - piece.fromUs) / piece.frameUs).roundToInt().coerceIn(0, piece.frames.size - 1)]
  }

  companion object {
    fun of(
      startUs: Long,
      endUs: Long,
      keyframes: Keyframes,
      fps: Int,
      fixed: FloatArray,
      make: (FloatArray) -> OverlaySettings,
    ): SettingsTrack {
      if (keyframes.isEmpty) return SettingsTrack(arrayOf(Piece(startUs, 1.0, arrayOf(make(fixed)))))
      val values = FloatArray(keyframes.channels)
      return sample(startUs, endUs, fps, listOf(keyframes.windowUs(startUs))) { timeUs ->
        keyframes.evaluate(timeUs - startUs, values)
        make(values)
      }
    }

    fun sample(
      startUs: Long,
      endUs: Long,
      fps: Int,
      windows: List<LongRange>,
      make: (Long) -> OverlaySettings,
    ): SettingsTrack {
      val frameUs = 1_000_000.0 / fps.coerceAtLeast(1)
      val pieces = ArrayList<Piece>()
      val endCursor = merged(windows, startUs, endUs).fold(startUs) { cursorUs, window ->
        if (window.first > cursorUs) pieces.add(Piece(cursorUs, frameUs, arrayOf(make(cursorUs))))
        val frames = Array(((window.last - window.first) / frameUs).toInt() + 2) { index ->
          make(minOf(window.last, window.first + (index * frameUs).roundToLong()))
        }
        pieces.add(Piece(window.first, frameUs, frames))
        window.last
      }
      if (endCursor < endUs || pieces.isEmpty()) pieces.add(Piece(endCursor, frameUs, arrayOf(make(endCursor))))
      return SettingsTrack(pieces.toTypedArray())
    }

    private fun merged(windows: List<LongRange>, startUs: Long, endUs: Long): List<LongRange> =
      windows
        .map { it.first.coerceIn(startUs, endUs)..it.last.coerceIn(startUs, endUs) }
        .filter { it.last > it.first }
        .sortedBy { it.first }
        .fold(emptyList<LongRange>()) { merged, window ->
          val last = merged.lastOrNull()
          if (last == null || window.first > last.last) merged + listOf(window)
          else merged.dropLast(1) + listOf(last.first..maxOf(last.last, window.last))
        }
  }
}

fun Keyframes.windowUs(startUs: Long): LongRange = (startUs + firstUs)..(startUs + lastUs)
