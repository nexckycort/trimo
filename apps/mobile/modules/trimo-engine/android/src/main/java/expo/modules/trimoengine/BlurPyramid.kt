package expo.modules.trimoengine

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RectF
import java.nio.IntBuffer
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.roundToInt
import kotlin.math.sqrt

// Halving first keeps the blur itself down to a few thousand pixels, whatever the text size.
class BlurPyramid(source: Bitmap) {
  private val levels = arrayListOf(source)
  private val paint = Paint(Paint.FILTER_BITMAP_FLAG)
  private var blurredRadius = -1f
  private var result = source

  fun blurred(radius: Float): Bitmap {
    if (radius == blurredRadius) return result
    var level = 0
    var left = radius
    while (left >= MAX_LEVEL_RADIUS && level < MAX_LEVELS) {
      left /= 2
      level++
    }
    blurredRadius = radius
    result = if (radius < 0.5f) levels[0] else boxBlurred(at(level), boxReach(left))
    return result
  }

  private fun at(level: Int): Bitmap {
    while (levels.size <= level) levels.add(halved(levels.last()))
    return levels[level]
  }

  private fun halved(source: Bitmap): Bitmap {
    val half = Bitmap.createBitmap(max(1, (source.width + 1) / 2), max(1, (source.height + 1) / 2), Bitmap.Config.ARGB_8888)
    Canvas(half).drawBitmap(source, null, RectF(0f, 0f, half.width.toFloat(), half.height.toFloat()), paint)
    return half
  }

  private fun boxBlurred(source: Bitmap, reach: Float): Bitmap {
    val width = source.width
    val height = source.height
    val pixels = IntArray(width * height)
    val scratch = IntArray(width * height)
    source.copyPixelsToBuffer(IntBuffer.wrap(pixels))
    repeat(PASSES) {
      blurLines(pixels, scratch, height, width, 1, width, reach)
      blurLines(scratch, pixels, width, height, width, 1, reach)
    }
    val target = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
    target.copyPixelsFromBuffer(IntBuffer.wrap(pixels))
    return target
  }

  private fun blurLines(from: IntArray, to: IntArray, lines: Int, length: Int, step: Int, stride: Int, reach: Float) {
    val whole = reach.toInt()
    val edge = ((reach - whole) * UNIT).roundToInt()
    val window = (whole * 2 + 1) * UNIT + edge * 2
    val span = if (edge > 0) whole + 1 else whole
    for (line in 0 until lines) {
      val start = line * stride
      for (index in 0 until length) {
        var a = 0
        var b = 0
        var c = 0
        var d = 0
        for (at in max(0, index - span)..minOf(length - 1, index + span)) {
          val pixel = from[start + at * step]
          val weight = if (abs(at - index) > whole) edge else UNIT
          a += (pixel ushr 24) * weight
          b += (pixel ushr 16 and 0xFF) * weight
          c += (pixel ushr 8 and 0xFF) * weight
          d += (pixel and 0xFF) * weight
        }
        to[start + index * step] = (a / window shl 24) or (b / window shl 16) or (c / window shl 8) or (d / window)
      }
    }
  }

  // Two passes of a box this wide spread as far as a gaussian of sigma radius / 2.
  private fun boxReach(radius: Float) = (sqrt(1.5f * radius * radius + 1) - 1) / 2

  private companion object {
    const val MAX_LEVEL_RADIUS = 4f
    const val UNIT = 256
    const val MAX_LEVELS = 6
    const val PASSES = 2
  }
}
