package expo.modules.trimoengine

import android.graphics.Bitmap
import android.graphics.Color
import android.net.Uri
import java.io.File
import kotlin.math.roundToInt

object CubeLuts {
  private const val MAX_SIZE = 64
  private const val CACHED = 4

  private val cache = object : LinkedHashMap<String, Bitmap>(CACHED, 0.75f, true) {
    override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, Bitmap>?) = size > CACHED
  }

  // A N x N² bitmap laid out like SingleColorLut: x is blue, y is green within the red plane.
  @Synchronized
  fun bitmap(uri: String): Bitmap? = cache[uri] ?: load(uri)?.also { cache[uri] = it }

  private fun load(uri: String): Bitmap? {
    val file = File(Uri.parse(uri).path ?: return null)
    if (!file.isFile) return null
    var size = 0
    var colors: IntArray? = null
    var index = 0
    file.bufferedReader().useLines { lines ->
      for (raw in lines) {
        val line = raw.trim()
        if (line.isEmpty() || line.startsWith("#")) continue
        if (line.startsWith("LUT_3D_SIZE")) {
          size = line.substringAfter("LUT_3D_SIZE").trim().toIntOrNull() ?: return null
          if (size < 2 || size > MAX_SIZE) return null
          colors = IntArray(size * size * size)
          continue
        }
        if (line[0].isLetter()) continue
        val target = colors ?: return null
        if (index >= target.size) return null
        val parts = line.split(WHITESPACE)
        if (parts.size != 3) return null
        val r = index % size
        val g = index / size % size
        val b = index / (size * size)
        target[b + size * (g + size * r)] = Color.argb(
          255,
          channel(parts[0]) ?: return null,
          channel(parts[1]) ?: return null,
          channel(parts[2]) ?: return null,
        )
        index++
      }
    }
    val filled = colors ?: return null
    if (index != filled.size) return null
    return Bitmap.createBitmap(filled, size, size * size, Bitmap.Config.ARGB_8888)
  }

  private fun channel(value: String): Int? =
    value.toFloatOrNull()?.let { (it.coerceIn(0f, 1f) * 255).roundToInt() }

  private val WHITESPACE = Regex("\\s+")
}
