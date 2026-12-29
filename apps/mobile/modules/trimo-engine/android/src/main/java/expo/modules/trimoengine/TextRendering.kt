package expo.modules.trimoengine

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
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
  val margin = fontSize * text.effectMargin
  val paddingX = fontSize * 0.4f + bleed + margin
  val paddingY = fontSize * 0.2f + bleed + margin
  val width = ceil(contentWidth + paddingX * 2).toInt().coerceAtLeast(1)
  val height = ceil(layout.height + paddingY * 2 + shadowDy).toInt().coerceAtLeast(1)
  val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
  val canvas = Canvas(bitmap)
  if (text.box != null && !text.box.lines) {
    val radius = fontSize * text.box.radius
    val paint = boxPaint(text.box)
    canvas.drawRoundRect(RectF(margin, margin, width - margin, height - margin), radius, radius, paint)
    if (text.box.tail) {
      val x = width - margin
      val y = height - margin
      val r = minOf(radius, width / 2f - margin, height / 2f - margin)
      canvas.drawPath(Path().apply {
        moveTo(x - r, y - r)
        lineTo(x - r * 0.12f, y - r)
        quadTo(x - r * 0.16f, y - r * 0.25f, x, y)
        quadTo(x - r * 0.65f, y, x - r, y - r * 0.35f)
        close()
      }, paint)
    }
  }
  canvas.translate(paddingX - contentLeft, paddingY)
  if (text.box != null && text.box.lines) canvas.drawPath(lineBoxes(layout, fontSize, text.box.radius), boxPaint(text.box))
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
  val reveal = if (text.isRevealed) TextReveal.of(text.text, layout, paddingX - contentLeft, paddingY, height) else null
  val halo = if (text.isGlowing) halo(text, paint, width, height, paddingX - contentLeft, paddingY, wrapWidth) else null
  return RenderedText(bitmap, fontSize, reveal, halo)
}

private fun boxPaint(box: EngineTextBox) = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = box.color }

private fun lineBoxes(layout: Layout, fontSize: Float, radius: Float): Path {
  val path = Path()
  for (line in 0 until layout.lineCount) {
    if (layout.getLineMax(line) <= 0f) continue
    val rect = RectF(
      layout.getLineLeft(line) - fontSize * 0.4f,
      layout.getLineTop(line) - fontSize * LINE_BOX_PADDING,
      layout.getLineRight(line) + fontSize * 0.4f,
      layout.getLineBottom(line) + fontSize * LINE_BOX_PADDING,
    )
    path.addRoundRect(rect, fontSize * radius, fontSize * radius, Path.Direction.CW)
  }
  return path
}

private const val LINE_BOX_PADDING = 0.1f

private fun halo(text: EngineText, paint: TextPaint, width: Int, height: Int, x: Float, y: Float, wrapWidth: Int): Bitmap {
  val glyphs = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
  paint.clearShadowLayer()
  paint.color = if (Color.luminance(text.color) < DARK_LUMINANCE) Color.WHITE else text.color
  Canvas(glyphs).run {
    translate(x, y)
    textLayout(styled(text, colored = false), text.align, paint, wrapWidth).draw(this)
  }
  return BlurPyramid(glyphs).blurred(paint.textSize * HALO_RADIUS)
}

private const val DARK_LUMINANCE = 0.25f
private const val HALO_RADIUS = 0.25f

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
