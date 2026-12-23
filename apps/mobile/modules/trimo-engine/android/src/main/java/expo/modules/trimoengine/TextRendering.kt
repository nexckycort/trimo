package expo.modules.trimoengine

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface
import android.text.Layout
import android.text.SpannableString
import android.text.Spanned
import android.text.StaticLayout
import android.text.TextPaint
import android.text.style.ForegroundColorSpan
import android.text.style.MetricAffectingSpan
import android.text.style.RelativeSizeSpan
import kotlin.math.ceil
import kotlin.math.max
import kotlin.math.min

class RenderedText(val bitmap: Bitmap, private val reveal: TextReveal?) {
  val characters: Int get() = reveal?.count ?: 0

  fun drawRevealed(canvas: Canvas, count: Int, paint: Paint) {
    reveal?.draw(canvas, bitmap, count, paint)
  }

  companion object {
    val EMPTY = RenderedText(Bitmap.createBitmap(1, 1, Bitmap.Config.ARGB_8888), null)
  }
}

class TextReveal(
  val count: Int,
  private val lineOf: IntArray,
  private val rightOf: FloatArray,
  private val lineTops: FloatArray,
  private val lineBottoms: FloatArray,
) {
  fun draw(canvas: Canvas, bitmap: Bitmap, revealed: Int, paint: Paint) {
    if (revealed <= 0) return
    val last = revealed - 1
    val line = lineOf[last]
    val top = lineTops[line]
    if (top > 0f) {
      canvas.save()
      canvas.clipRect(0f, 0f, bitmap.width.toFloat(), top)
      canvas.drawBitmap(bitmap, 0f, 0f, paint)
      canvas.restore()
    }
    canvas.save()
    canvas.clipRect(0f, top, rightOf[last], lineBottoms[line])
    canvas.drawBitmap(bitmap, 0f, 0f, paint)
    canvas.restore()
  }

  companion object {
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
        lines.size,
        lines.toIntArray(),
        rights.toFloatArray(),
        FloatArray(layout.lineCount) { if (it == 0) 0f else offsetY + layout.getLineTop(it) },
        FloatArray(layout.lineCount) { if (it == lastLine) height.toFloat() else offsetY + layout.getLineBottom(it) },
      )
    }
  }
}

// Unhinted advances, so a line is as wide and wraps the same in the preview as in a larger export.
private const val TEXT_FLAGS = Paint.ANTI_ALIAS_FLAG or Paint.SUBPIXEL_TEXT_FLAG or Paint.LINEAR_TEXT_FLAG

fun renderText(text: EngineText, frameWidth: Int, frameHeight: Int): RenderedText {
  val baseSize = text.maxSize * frameHeight
  val maxWidth = frameWidth * 0.9f
  val fill = styled(text, colored = true)
  val paint = TextPaint(TEXT_FLAGS).apply {
    color = text.color
    textSize = baseSize
    typeface = TextFonts.typeface(text.font)
  }
  val fontSize = baseSize * min(1f, maxWidth / widestWord(fill, paint))
  paint.textSize = fontSize
  val wrapWidth = ceil(max(maxWidth, widestWord(fill, paint))).toInt().coerceAtLeast(1)
  val stroke = text.stroke
  val strokeWidth = (stroke?.width ?: 0f) * fontSize
  val shadowRadius = if (text.shadow) fontSize * 0.08f else 0f
  val shadowDy = if (text.shadow) fontSize * 0.04f else 0f
  val layout = textLayout(fill, text.align, paint, wrapWidth)
  val outline = if (stroke != null && text.spans.any { it.color != null }) textLayout(styled(text, colored = false), text.align, paint, wrapWidth) else layout
  val lines = 0 until layout.lineCount
  val contentLeft = lines.minOf { layout.getLineLeft(it) }
  val contentWidth = lines.maxOf { layout.getLineRight(it) } - contentLeft
  val bleed = strokeWidth / 2 + shadowRadius
  val paddingX = fontSize * 0.4f + bleed
  val paddingY = fontSize * 0.2f + bleed
  val width = ceil(contentWidth + paddingX * 2).toInt().coerceAtLeast(1)
  val height = ceil(layout.height + paddingY * 2 + shadowDy).toInt().coerceAtLeast(1)
  val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
  val canvas = Canvas(bitmap)
  if (text.background) {
    val box = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.argb(140, 0, 0, 0) }
    val radius = fontSize * 0.25f
    canvas.drawRoundRect(RectF(0f, 0f, width.toFloat(), height.toFloat()), radius, radius, box)
  }
  canvas.translate(paddingX - contentLeft, paddingY)
  if (text.shadow) paint.setShadowLayer(shadowRadius, 0f, shadowDy, SHADOW_COLOR)
  if (stroke != null) {
    paint.style = Paint.Style.STROKE
    paint.strokeJoin = Paint.Join.ROUND
    paint.strokeWidth = strokeWidth
    paint.color = stroke.color
    outline.draw(canvas)
    paint.clearShadowLayer()
    paint.style = Paint.Style.FILL
    paint.color = text.color
  }
  layout.draw(canvas)
  val reveal = if (text.isTypewriter) TextReveal.of(text.text, layout, paddingX - contentLeft, paddingY, height) else null
  return RenderedText(bitmap, reveal)
}

private fun textLayout(content: CharSequence, align: String, paint: TextPaint, maxWidth: Int): StaticLayout =
  StaticLayout.Builder.obtain(content, 0, content.length, paint, maxWidth)
    .setAlignment(alignment(align))
    .setIncludePad(false)
    .setHyphenationFrequency(Layout.HYPHENATION_FREQUENCY_NONE)
    .build()

private fun widestWord(content: CharSequence, paint: TextPaint): Float =
  WORD.findAll(content).maxOfOrNull { Layout.getDesiredWidth(content, it.range.first, it.range.last + 1, paint) } ?: 0f

private val WORD = Regex("\\S+")

private fun styled(text: EngineText, colored: Boolean): CharSequence {
  if (text.spans.isEmpty()) return text.text
  val spannable = SpannableString(text.text)
  for (span in text.spans) {
    val start = span.start.coerceIn(0, text.text.length)
    val end = span.end.coerceIn(start, text.text.length)
    if (start == end) continue
    span.font?.let { spannable.setSpan(FontSpan(TextFonts.typeface(it)), start, end, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE) }
    span.sizeScale?.let { spannable.setSpan(RelativeSizeSpan(it), start, end, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE) }
    if (colored) span.color?.let { spannable.setSpan(ForegroundColorSpan(it), start, end, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE) }
  }
  return spannable
}

private class FontSpan(private val typeface: Typeface) : MetricAffectingSpan() {
  override fun updateMeasureState(paint: TextPaint) {
    paint.typeface = typeface
  }

  override fun updateDrawState(paint: TextPaint) {
    paint.typeface = typeface
  }
}

private val SHADOW_COLOR = Color.argb(160, 0, 0, 0)

private fun alignment(align: String) = when (align) {
  "left" -> Layout.Alignment.ALIGN_NORMAL
  "right" -> Layout.Alignment.ALIGN_OPPOSITE
  else -> Layout.Alignment.ALIGN_CENTER
}
