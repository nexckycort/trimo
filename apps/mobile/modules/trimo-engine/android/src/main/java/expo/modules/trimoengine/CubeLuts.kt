package expo.modules.trimoengine

import android.graphics.Bitmap
import android.graphics.Color
import android.net.Uri
import java.io.File
import kotlin.math.floor
import kotlin.math.min
import kotlin.math.roundToInt

object CubeLuts {
  private const val MAX_FILE_SIZE = 65
  // The texture is size x size², and 64² is already the largest height old GPUs accept.
  private const val MAX_TEXTURE_SIZE = 64
  private const val RESAMPLED_SIZE = 33
  private const val CACHED = 4

  private val cache = object : LinkedHashMap<String, Bitmap>(CACHED, 0.75f, true) {
    override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, Bitmap>?) = size > CACHED
  }

  @Synchronized
  fun bitmap(uri: String): Bitmap? = cache[uri] ?: load(uri)?.also { cache[uri] = it }

  fun prepareExport(uri: String) {
    val bitmap = requireNotNull(load(uri)) { "Unreadable LUT" }
    synchronized(this) { cache[uri] = bitmap }
  }

  private fun load(uri: String): Bitmap? {
    val file = File(Uri.parse(uri).path ?: return null)
    if (!file.isFile) return null
    var size = 0
    var values: FloatArray? = null
    var index = 0
    file.bufferedReader().useLines { lines ->
      for (raw in lines) {
        val line = raw.trim()
        if (line.isEmpty() || line[0] == '#') continue
        if (line.startsWith("LUT_3D_SIZE")) {
          size = line.substringAfter("LUT_3D_SIZE").trim().toIntOrNull() ?: return null
          if (size < 2 || size > MAX_FILE_SIZE) return null
          values = FloatArray(size * size * size * 3)
          continue
        }
        if (line[0].isLetter()) continue
        val target = values ?: return null
        if (index >= size * size * size || !readTriple(line, target, index * 3)) return null
        index++
      }
    }
    val filled = values ?: return null
    if (index != size * size * size) return null
    return if (size > MAX_TEXTURE_SIZE) texture(resample(filled, size, RESAMPLED_SIZE), RESAMPLED_SIZE)
    else texture(filled, size)
  }

  private fun texture(values: FloatArray, size: Int): Bitmap {
    val colors = IntArray(size * size * size)
    for (index in colors.indices) {
      val r = index % size
      val g = index / size % size
      val b = index / (size * size)
      colors[b + size * (g + size * r)] =
        Color.argb(255, channel(values[index * 3]), channel(values[index * 3 + 1]), channel(values[index * 3 + 2]))
    }
    return Bitmap.createBitmap(colors, size, size * size, Bitmap.Config.ARGB_8888)
  }

  private fun resample(values: FloatArray, size: Int, target: Int): FloatArray {
    val scale = (size - 1).toFloat() / (target - 1)
    val out = FloatArray(target * target * target * 3)
    for (index in 0 until target * target * target) {
      val r = index % target * scale
      val g = index / target % target * scale
      val b = index / (target * target) * scale
      for (channel in 0 until 3) out[index * 3 + channel] = trilinear(values, size, r, g, b, channel)
    }
    return out
  }

  private fun trilinear(values: FloatArray, size: Int, r: Float, g: Float, b: Float, channel: Int): Float {
    val r0 = min(floor(r).toInt(), size - 2)
    val g0 = min(floor(g).toInt(), size - 2)
    val b0 = min(floor(b).toInt(), size - 2)
    val fr = r - r0
    val fg = g - g0
    val fb = b - b0
    fun at(dr: Int, dg: Int, db: Int) = values[((r0 + dr) + size * ((g0 + dg) + size * (b0 + db))) * 3 + channel]
    fun lerp(from: Float, to: Float, t: Float) = from + (to - from) * t
    val low = lerp(lerp(at(0, 0, 0), at(1, 0, 0), fr), lerp(at(0, 1, 0), at(1, 1, 0), fr), fg)
    val high = lerp(lerp(at(0, 0, 1), at(1, 0, 1), fr), lerp(at(0, 1, 1), at(1, 1, 1), fr), fg)
    return lerp(low, high, fb)
  }

  private fun readTriple(line: String, out: FloatArray, offset: Int): Boolean {
    var start = 0
    var count = 0
    while (start < line.length) {
      while (start < line.length && line[start].isWhitespace()) start++
      if (start == line.length) break
      var end = start
      while (end < line.length && !line[end].isWhitespace()) end++
      if (count == 3) return false
      out[offset + count++] = line.substring(start, end).toFloatOrNull() ?: return false
      start = end
    }
    return count == 3
  }

  private fun channel(value: Float): Int = (value.coerceIn(0f, 1f) * 255).roundToInt()
}
