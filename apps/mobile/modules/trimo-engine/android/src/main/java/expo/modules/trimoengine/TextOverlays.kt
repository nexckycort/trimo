package expo.modules.trimoengine

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface
import android.text.Layout
import android.text.StaticLayout
import android.text.TextPaint
import androidx.annotation.OptIn
import androidx.media3.common.Effect
import androidx.media3.common.OverlaySettings
import androidx.media3.common.util.Size
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.BitmapOverlay
import androidx.media3.effect.OverlayEffect
import androidx.media3.effect.StaticOverlaySettings
import androidx.media3.effect.TextureOverlay
import kotlin.math.ceil

@OptIn(UnstableApi::class)
object TextOverlays {
  // OverlayShaderProgram rejects more than 15 SDR overlays per effect.
  private const val MAX_OVERLAYS_PER_EFFECT = 15

  fun forSegment(timeline: EngineTimeline, segment: EngineSegment, fps: Int): List<Effect> {
    val segmentEndUs = segment.startUs + segment.durationUs
    return timeline.texts
      .filter { it.startUs < segmentEndUs && it.endUs > segment.startUs }
      .map<EngineText, TextureOverlay> { TextBitmapOverlay(it, fps) }
      .chunked(MAX_OVERLAYS_PER_EFFECT)
      .map { OverlayEffect(it) }
  }
}

@OptIn(UnstableApi::class)
private class TextBitmapOverlay(private val text: EngineText, fps: Int) : BitmapOverlay() {
  private var bitmap: Bitmap = Bitmap.createBitmap(1, 1, Bitmap.Config.ARGB_8888)
  private var renderedHeight = 0

  private val visible = SettingsTrack.of(
    text.startUs,
    text.endUs,
    text.keyframes,
    fps,
    floatArrayOf(text.x, text.y, text.size),
  ) { values ->
    val scale = values[2] / text.maxSize
    StaticOverlaySettings.Builder()
      .setBackgroundFrameAnchor(values[0] * 2 - 1, 1 - values[1] * 2)
      .setScale(scale, scale)
      .build()
  }
  private val hidden: OverlaySettings = StaticOverlaySettings.Builder().setAlphaScale(0f).build()

  override fun configure(videoSize: Size) {
    if (videoSize.height == renderedHeight) return
    renderedHeight = videoSize.height
    bitmap = render(text, videoSize.width, videoSize.height)
  }

  override fun getBitmap(presentationTimeUs: Long): Bitmap = bitmap

  override fun getOverlaySettings(presentationTimeUs: Long): OverlaySettings =
    if (presentationTimeUs >= text.startUs && presentationTimeUs < text.endUs) {
      visible.at(presentationTimeUs)
    } else {
      hidden
    }
}

@OptIn(UnstableApi::class)
class TextLayer : BitmapOverlay() {
  @Volatile var texts: List<EngineText> = emptyList()

  private var frameWidth = 0
  private var frameHeight = 0
  private var layer: Bitmap = Bitmap.createBitmap(1, 1, Bitmap.Config.ARGB_8888)
  private var canvas = Canvas(layer)
  private var renderedTexts: List<EngineText>? = null
  private var rendered: List<Bitmap> = emptyList()
  private var drawnKey = Long.MIN_VALUE
  private val placement = FloatArray(3)
  private val matrix = Matrix()
  private val paint = Paint(Paint.FILTER_BITMAP_FLAG)

  override fun configure(videoSize: Size) {
    if (videoSize.width == frameWidth && videoSize.height == frameHeight) return
    frameWidth = videoSize.width
    frameHeight = videoSize.height
    layer = Bitmap.createBitmap(frameWidth, frameHeight, Bitmap.Config.ARGB_8888)
    canvas = Canvas(layer)
    renderedTexts = null
  }

  override fun getBitmap(presentationTimeUs: Long): Bitmap {
    val current = texts
    if (frameWidth == 0) return layer
    if (current !== renderedTexts) {
      rendered = current.map { render(it, frameWidth, frameHeight) }
      renderedTexts = current
      drawnKey = Long.MIN_VALUE
    }
    val key = visibleKey(current, presentationTimeUs)
    if (key != drawnKey) {
      drawnKey = key
      layer.eraseColor(Color.TRANSPARENT)
      for (index in current.indices) {
        val text = current[index]
        if (presentationTimeUs < text.startUs || presentationTimeUs >= text.endUs) continue
        val bitmap = rendered[index]
        text.placementAt(presentationTimeUs, placement)
        val scale = placement[2] / text.maxSize
        matrix.setTranslate(-bitmap.width / 2f, -bitmap.height / 2f)
        matrix.postScale(scale, scale)
        matrix.postTranslate(placement[0] * frameWidth, placement[1] * frameHeight)
        canvas.drawBitmap(bitmap, matrix, paint)
      }
    }
    return layer
  }

  private fun visibleKey(texts: List<EngineText>, presentationTimeUs: Long): Long {
    var key = 1L
    for (index in texts.indices) {
      val text = texts[index]
      if (presentationTimeUs < text.startUs || presentationTimeUs >= text.endUs) continue
      key = key * 31 + index + 1
      if (!text.keyframes.isEmpty) {
        key = key * 31 + (presentationTimeUs - text.startUs).coerceIn(text.keyframes.firstUs, text.keyframes.lastUs)
      }
    }
    return key
  }
}

private fun EngineText.placementAt(timeUs: Long, out: FloatArray) {
  if (keyframes.isEmpty) {
    out[0] = x
    out[1] = y
    out[2] = size
    return
  }
  keyframes.evaluate(timeUs - startUs, out)
}

private fun render(text: EngineText, frameWidth: Int, frameHeight: Int): Bitmap {
  val fontSize = text.maxSize * frameHeight
  val paint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
    color = text.color
    textSize = fontSize
    typeface = Typeface.DEFAULT_BOLD
  }
  val maxWidth = (frameWidth * 0.9f).toInt().coerceAtLeast(1)
  val layout = StaticLayout.Builder.obtain(text.text, 0, text.text.length, paint, maxWidth)
    .setAlignment(Layout.Alignment.ALIGN_CENTER)
    .setIncludePad(false)
    .build()
  val contentWidth = (0 until layout.lineCount).maxOf { layout.getLineWidth(it) }
  val paddingX = fontSize * 0.4f
  val paddingY = fontSize * 0.2f
  val width = ceil(contentWidth + paddingX * 2).toInt().coerceAtLeast(1)
  val height = ceil(layout.height + paddingY * 2).toInt().coerceAtLeast(1)
  val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
  val canvas = Canvas(bitmap)
  if (text.background) {
    val box = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.argb(140, 0, 0, 0) }
    val radius = fontSize * 0.25f
    canvas.drawRoundRect(RectF(0f, 0f, width.toFloat(), height.toFloat()), radius, radius, box)
  }
  canvas.translate(paddingX - (maxWidth - contentWidth) / 2, paddingY)
  layout.draw(canvas)
  return bitmap
}
