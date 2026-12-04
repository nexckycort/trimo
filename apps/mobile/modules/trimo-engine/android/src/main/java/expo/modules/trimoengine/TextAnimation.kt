package expo.modules.trimoengine

import android.graphics.Color
import org.json.JSONObject
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min

data class EngineTextAnimation(val kind: String, val durationUs: Long) {
  val isTypewriter: Boolean get() = kind == "typewriter"
  val activeUs: Double get() = if (kind == "none") 0.0 else durationUs.toDouble()

  companion object {
    fun parse(json: JSONObject) = EngineTextAnimation(json.getString("kind"), json.getDouble("durationUs").toLong())
  }
}

data class EngineStroke(val color: Int, val width: Float)

data class EngineSpan(val start: Int, val end: Int, val font: String?, val color: Int?, val sizeScale: Float?) {
  companion object {
    fun parse(json: JSONObject) = EngineSpan(
      start = json.getInt("start"),
      end = json.getInt("end"),
      font = if (json.has("font")) json.getString("font") else null,
      color = if (json.has("color")) Color.parseColor(json.getString("color")) else null,
      sizeScale = if (json.has("sizeScale")) json.getDouble("sizeScale").toFloat() else null,
    )
  }
}

class TextAnimationState {
  var opacity = 1.0
  var dx = 0.0
  var dy = 0.0
  var scale = 1.0
  var revealFraction = 1.0

  fun evaluate(text: EngineText, timeUs: Long) {
    opacity = 1.0
    dx = 0.0
    dy = 0.0
    scale = 1.0
    revealFraction = 1.0
    val inUs = text.animInWindowUs
    val outUs = text.animOutWindowUs
    apply(text.animIn.kind, progress((timeUs - text.startUs).toDouble(), inUs), 1)
    apply(text.animOut.kind, progress((text.endUs - timeUs).toDouble(), outUs), -1)
  }

  private fun apply(kind: String, p: Double, direction: Int) {
    when (kind) {
      "fade" -> opacity *= p
      "slideUp", "slideDown" -> {
        val eased = 1 - (1 - p) * (1 - p) * (1 - p)
        val sign = if (kind == "slideUp") direction else -direction
        opacity *= eased
        dy += sign * (1 - eased) * SLIDE_DISTANCE
      }
      "pop" -> {
        val q = p - 1
        opacity *= min(1.0, p * 3)
        scale *= max(0.01, 1 + 2.70158 * q * q * q + 1.70158 * q * q)
      }
      "typewriter" -> revealFraction = min(revealFraction, p)
      "bounce" -> {
        opacity *= min(1.0, p * 4)
        dy += -(1 - bounceOut(p)) * BOUNCE_HEIGHT
      }
    }
  }

  companion object {
    private const val SLIDE_DISTANCE = 0.1
    private const val BOUNCE_HEIGHT = 0.15

    fun revealedCharacters(revealFraction: Double, count: Int): Int =
      min(count, max(0, floor(revealFraction * count).toInt()))

    private fun progress(elapsedUs: Double, durationUs: Double): Double =
      if (durationUs <= 0) 1.0 else min(1.0, max(0.0, elapsedUs / durationUs))

    private fun bounceOut(p: Double): Double = when {
      p < 1 / 2.75 -> 7.5625 * p * p
      p < 2 / 2.75 -> 7.5625 * (p - 1.5 / 2.75) * (p - 1.5 / 2.75) + 0.75
      p < 2.5 / 2.75 -> 7.5625 * (p - 2.25 / 2.75) * (p - 2.25 / 2.75) + 0.9375
      else -> 7.5625 * (p - 2.625 / 2.75) * (p - 2.625 / 2.75) + 0.984375
    }
  }
}

val EngineText.isAnimated: Boolean get() = animInWindowUs > 0 || animOutWindowUs > 0

val EngineText.isTypewriter: Boolean get() = animIn.isTypewriter || animOut.isTypewriter

fun EngineText.isAnimatingAt(timeUs: Long): Boolean =
  timeUs - startUs < animInWindowUs || endUs - timeUs < animOutWindowUs

private val EngineText.animationFit: Double
  get() {
    val totalUs = animIn.activeUs + animOut.activeUs
    val lengthUs = max(0L, endUs - startUs).toDouble()
    return if (totalUs > lengthUs) lengthUs / totalUs else 1.0
  }

val EngineText.animInWindowUs: Double get() = animIn.activeUs * animationFit

val EngineText.animOutWindowUs: Double get() = animOut.activeUs * animationFit
