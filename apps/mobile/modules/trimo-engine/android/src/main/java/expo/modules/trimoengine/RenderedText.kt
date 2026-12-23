package expo.modules.trimoengine

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.PorterDuff
import android.graphics.PorterDuffXfermode
import android.graphics.RectF
import android.text.StaticLayout
import kotlin.math.PI
import kotlin.math.ceil
import kotlin.math.max
import kotlin.math.roundToInt
import kotlin.math.sin

class RenderedText(
  val bitmap: Bitmap,
  val fontSize: Float,
  val reveal: TextReveal?,
  private val halo: Bitmap?,
) {
  private val bounds = RectF(0f, 0f, bitmap.width.toFloat(), bitmap.height.toFloat())
  private val pyramid by lazy(LazyThreadSafetyMode.NONE) { BlurPyramid(bitmap) }
  private val columns = ceil(bitmap.width / max(1f, fontSize * WAVE_COLUMN)).toInt().coerceIn(1, MAX_COLUMNS)
  private val mesh by lazy(LazyThreadSafetyMode.NONE) { FloatArray((columns + 1) * 4) }

  fun drawBlurred(canvas: Canvas, blur: Double, paint: Paint) {
    canvas.drawBitmap(pyramid.blurred((blur * fontSize).toFloat()), null, bounds, paint)
  }

  fun drawGlowing(canvas: Canvas, glow: Double, paint: Paint) {
    canvas.drawBitmap(bitmap, 0f, 0f, paint)
    val light = halo ?: return
    paint.alpha = (glow * 255).roundToInt()
    paint.xfermode = SCREEN
    canvas.drawBitmap(light, null, bounds, paint)
    paint.xfermode = null
    paint.alpha = 255
  }

  fun drawWaving(canvas: Canvas, wave: Double, phase: Double, paint: Paint) {
    val amplitude = wave * WAVE_HEIGHT * fontSize
    val bottom = (columns + 1) * 2
    for (column in 0..columns) {
      val x = bitmap.width * column / columns.toFloat()
      val dy = (amplitude * sin(phase - 2 * PI * x / (WAVE_LENGTH * fontSize))).toFloat()
      mesh[column * 2] = x
      mesh[column * 2 + 1] = dy
      mesh[bottom + column * 2] = x
      mesh[bottom + column * 2 + 1] = bitmap.height + dy
    }
    canvas.drawBitmapMesh(bitmap, columns, 1, mesh, 0, null, 0, paint)
  }

  companion object {
    private const val WAVE_COLUMN = 0.2f
    private const val WAVE_HEIGHT = 0.18
    private const val WAVE_LENGTH = 6.0
    private const val MAX_COLUMNS = 200
    private val SCREEN = PorterDuffXfermode(PorterDuff.Mode.SCREEN)
    val EMPTY = RenderedText(Bitmap.createBitmap(1, 1, Bitmap.Config.ARGB_8888), 1f, null, null)
  }
}

class TextReveal(
  val count: Int,
  val wordEnds: IntArray,
  private val lineOf: IntArray,
  private val rightOf: FloatArray,
  private val firstLeft: Float,
  private val lineTops: FloatArray,
  private val lineBottoms: FloatArray,
  private val cursorTops: FloatArray,
  private val cursorBottoms: FloatArray,
) {
  fun draw(canvas: Canvas, bitmap: Bitmap, cut: RevealCut, paint: Paint) {
    if (cut.shown >= count) return canvas.drawBitmap(bitmap, 0f, 0f, paint)
    val last = max(cut.shown, cut.next) - 1
    if (last < 0) return
    val line = lineOf[last]
    if (line > 0) canvas.drawClipped(bitmap, 0f, 0f, bitmap.width.toFloat(), lineTops[line], paint)
    val shownRight = if (cut.shown > 0 && lineOf[cut.shown - 1] == line) rightOf[cut.shown - 1] else 0f
    if (shownRight > 0f) canvas.drawClipped(bitmap, 0f, lineTops[line], shownRight, lineBottoms[line], paint)
    if (cut.next <= cut.shown) return
    paint.alpha = (cut.nextOpacity * 255).roundToInt()
    canvas.drawClipped(bitmap, shownRight, lineTops[line], rightOf[last], lineBottoms[line], paint)
    paint.alpha = 255
  }

  fun drawCursor(canvas: Canvas, shown: Int, fontSize: Float, paint: Paint) {
    val line = if (shown > 0) lineOf[shown - 1] else 0
    val left = if (shown > 0) rightOf[shown - 1] else firstLeft
    canvas.drawRect(left, cursorTops[line], left + max(2f, fontSize * CURSOR_WIDTH), cursorBottoms[line], paint)
  }

  private fun Canvas.drawClipped(bitmap: Bitmap, left: Float, top: Float, right: Float, bottom: Float, paint: Paint) {
    save()
    clipRect(left, top, right, bottom)
    drawBitmap(bitmap, 0f, 0f, paint)
    restore()
  }

  companion object {
    private const val CURSOR_WIDTH = 0.06f

    fun of(content: String, layout: StaticLayout, offsetX: Float, offsetY: Float, height: Int): TextReveal {
      val lines = ArrayList<Int>(content.length)
      val rights = ArrayList<Float>(content.length)
      for (line in 0 until layout.lineCount) {
        val end = layout.getLineEnd(line)
        for (offset in layout.getLineStart(line) until end) {
          if (content[offset] == '\n') continue
          val right = if (offset + 1 >= end) layout.getLineRight(line) else layout.getPrimaryHorizontal(offset + 1)
          lines.add(line)
          rights.add(offsetX + right)
        }
      }
      val lastLine = layout.lineCount - 1
      return TextReveal(
        count = lines.size,
        wordEnds = RevealCut.wordEnds(content),
        lineOf = lines.toIntArray(),
        rightOf = rights.toFloatArray(),
        firstLeft = offsetX + layout.getLineLeft(0),
        lineTops = FloatArray(layout.lineCount) { if (it == 0) 0f else offsetY + layout.getLineTop(it) },
        lineBottoms = FloatArray(layout.lineCount) { if (it == lastLine) height.toFloat() else offsetY + layout.getLineBottom(it) },
        cursorTops = FloatArray(layout.lineCount) { offsetY + layout.getLineTop(it) },
        cursorBottoms = FloatArray(layout.lineCount) { offsetY + layout.getLineBottom(it) },
      )
    }
  }
}

class RevealCut {
  var shown = 0
    private set
  var next = 0
    private set
  var nextOpacity = 0.0
    private set

  fun set(fraction: Double, by: String, count: Int, wordEnds: IntArray) {
    nextOpacity = 0.0
    if (fraction >= 1) {
      shown = count
      next = count
      return
    }
    if (by == "letter") {
      shown = (fraction * count).toInt().coerceIn(0, count)
      next = shown
      return
    }
    val reached = fraction.coerceAtLeast(0.0) * wordEnds.size
    val words = reached.toInt()
    shown = if (words == 0) 0 else wordEnds[words - 1]
    next = shown
    if (by == "word" || words >= wordEnds.size) return
    next = wordEnds[words]
    nextOpacity = ((reached - words) * FADE_STEPS).roundToInt() / FADE_STEPS
  }

  companion object {
    private const val FADE_STEPS = 8.0
    private val WORD = Regex("\\S+")

    fun wordEnds(content: String): IntArray =
      WORD.findAll(content).map { word ->
        word.range.last + 1 - (0 until word.range.first).count { content[it] == '\n' }
      }.toList().toIntArray()
  }
}
