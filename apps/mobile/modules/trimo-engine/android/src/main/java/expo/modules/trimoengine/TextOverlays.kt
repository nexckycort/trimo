package expo.modules.trimoengine

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.Paint
import androidx.annotation.OptIn
import androidx.media3.common.Effect
import androidx.media3.common.OverlaySettings
import androidx.media3.common.util.Size
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.BitmapOverlay
import androidx.media3.effect.OverlayEffect
import androidx.media3.effect.StaticOverlaySettings
import androidx.media3.effect.TextureOverlay
import kotlin.math.roundToInt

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
  private var rendered = RenderedText.EMPTY
  private var revealed = RenderedText.EMPTY.bitmap
  private var revealCanvas = Canvas()
  private var drawnCount = -1
  private var renderedHeight = 0
  private val state = TextAnimationState()
  private val paint = Paint(Paint.FILTER_BITMAP_FLAG)

  private val visible = if (text.isAnimated) animatedTrack(fps) else staticTrack(fps)
  private val hidden: OverlaySettings = StaticOverlaySettings.Builder().setAlphaScale(0f).build()

  private fun staticTrack(fps: Int) = SettingsTrack.of(
    text.startUs,
    text.endUs,
    text.keyframes,
    fps,
    floatArrayOf(text.x, text.y, text.size),
  ) { values -> settings(values[0].toDouble(), values[1].toDouble(), (values[2] / text.maxSize).toDouble(), 1.0) }

  private fun animatedTrack(fps: Int): SettingsTrack {
    val placement = FloatArray(3)
    val animation = TextAnimationState()
    return SettingsTrack.sample(text.startUs, text.endUs, fps) { timeUs ->
      text.placementAt(timeUs, placement)
      animation.evaluate(text, timeUs)
      settings(
        placement[0] + animation.dx,
        placement[1] + animation.dy,
        placement[2] / text.maxSize * animation.scale,
        animation.opacity,
      )
    }
  }

  private fun settings(x: Double, y: Double, scale: Double, opacity: Double): OverlaySettings =
    StaticOverlaySettings.Builder()
      .setBackgroundFrameAnchor((x * 2 - 1).toFloat(), (1 - y * 2).toFloat())
      .setScale(scale.toFloat(), scale.toFloat())
      .setAlphaScale(opacity.toFloat().coerceIn(0f, 1f))
      .build()

  override fun configure(videoSize: Size) {
    if (videoSize.height == renderedHeight) return
    renderedHeight = videoSize.height
    rendered = renderText(text, videoSize.width, videoSize.height)
    if (rendered.characters > 0) {
      revealed = Bitmap.createBitmap(rendered.bitmap.width, rendered.bitmap.height, Bitmap.Config.ARGB_8888)
      revealCanvas = Canvas(revealed)
      drawnCount = -1
    }
  }

  override fun getBitmap(presentationTimeUs: Long): Bitmap {
    if (rendered.characters == 0) return rendered.bitmap
    state.evaluate(text, presentationTimeUs)
    val count = TextAnimationState.revealedCharacters(state.revealFraction, rendered.characters)
    if (count == rendered.characters) return rendered.bitmap
    if (count != drawnCount) {
      drawnCount = count
      revealed.eraseColor(Color.TRANSPARENT)
      rendered.drawRevealed(revealCanvas, count, paint)
    }
    return revealed
  }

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
  private var rendered: List<RenderedText> = emptyList()
  private var drawnKey = Long.MIN_VALUE
  private val placement = FloatArray(3)
  private val state = TextAnimationState()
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
      rendered = current.map { renderText(it, frameWidth, frameHeight) }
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
        draw(text, rendered[index], presentationTimeUs)
      }
    }
    return layer
  }

  private fun draw(text: EngineText, image: RenderedText, presentationTimeUs: Long) {
    state.evaluate(text, presentationTimeUs)
    if (state.opacity <= 0) return
    text.placementAt(presentationTimeUs, placement)
    val scale = (placement[2] / text.maxSize * state.scale).toFloat()
    matrix.setTranslate(-image.bitmap.width / 2f, -image.bitmap.height / 2f)
    matrix.postScale(scale, scale)
    matrix.postTranslate(
      ((placement[0] + state.dx) * frameWidth).toFloat(),
      ((placement[1] + state.dy) * frameHeight).toFloat(),
    )
    paint.alpha = (state.opacity.coerceAtMost(1.0) * 255).roundToInt()
    val count = TextAnimationState.revealedCharacters(state.revealFraction, image.characters)
    if (count == image.characters) {
      canvas.drawBitmap(image.bitmap, matrix, paint)
      return
    }
    canvas.save()
    canvas.concat(matrix)
    image.drawRevealed(canvas, count, paint)
    canvas.restore()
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
      if (text.isAnimatingAt(presentationTimeUs)) key = key * 31 + presentationTimeUs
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
