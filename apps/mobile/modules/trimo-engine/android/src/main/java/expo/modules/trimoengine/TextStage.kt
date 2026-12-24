package expo.modules.trimoengine

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import kotlin.math.roundToInt

class TextStage {
  private val state = TextAnimationState()
  private val cut = RevealCut()
  private val paint = Paint(Paint.FILTER_BITMAP_FLAG)
  private val cursorPaint = Paint()
  private var scratch = Bitmap.createBitmap(1, 1, Bitmap.Config.ARGB_8888)
  private var canvas = Canvas(scratch)
  private var drawnText: RenderedText? = null
  private var drawnKey = 0L

  fun draw(text: EngineText, rendered: RenderedText, timeUs: Long): Bitmap {
    state.evaluate(text, timeUs)
    val reveal = rendered.reveal
    if (reveal != null) cut.set(state.revealFraction, state.revealBy, reveal.count, reveal.wordEnds)
    val partial = reveal != null && cut.shown < reveal.count
    val blur = stepped(state.blur * 2)
    val glow = stepped(state.glow)
    val cursor = reveal != null && state.cursor
    if (!partial && !cursor && blur == 0 && glow == 0 && state.wave == 0.0) return rendered.bitmap
    val key = keyOf(partial, cursor, blur, glow)
    if (rendered === drawnText && key == drawnKey && state.wave == 0.0) return scratch
    drawnText = rendered
    drawnKey = if (state.wave == 0.0) key else -1L
    prepare(rendered.bitmap)
    when {
      partial -> reveal!!.draw(canvas, rendered.bitmap, cut, paint)
      state.wave > 0.0 -> rendered.drawWaving(canvas, state.wave, state.wavePhase, paint)
      glow > 0 -> rendered.drawGlowing(canvas, glow / STEPS, paint)
      blur > 0 -> rendered.drawBlurred(canvas, blur / STEPS / 2, paint)
      else -> canvas.drawBitmap(rendered.bitmap, 0f, 0f, paint)
    }
    if (cursor) {
      cursorPaint.color = text.color
      reveal!!.drawCursor(canvas, cut.shown, rendered.fontSize, cursorPaint)
    }
    return scratch
  }

  private fun keyOf(partial: Boolean, cursor: Boolean, blur: Int, glow: Int): Long {
    val shown = if (partial) cut.shown + 1L else 0L
    val fade = if (partial) (cut.nextOpacity * STEPS).roundToInt() else 0
    return (shown shl 24) or (fade.toLong() shl 17) or (blur.toLong() shl 11) or (glow.toLong() shl 5) or (if (cursor) 1L else 0L)
  }

  private fun prepare(source: Bitmap) {
    if (scratch.width != source.width || scratch.height != source.height) {
      scratch = Bitmap.createBitmap(source.width, source.height, Bitmap.Config.ARGB_8888)
      canvas = Canvas(scratch)
      return
    }
    scratch.eraseColor(Color.TRANSPARENT)
  }

  private fun stepped(amount: Double) = (amount * STEPS).roundToInt().coerceIn(0, STEPS.toInt())

  private companion object {
    const val STEPS = 16.0
  }
}
