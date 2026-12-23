package expo.modules.trimoengine

import android.graphics.Color
import org.json.JSONObject
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min

data class EngineTextAnimation(
  val kind: String,
  val durationUs: Long,
  val byWord: Boolean = false,
  val cursor: Boolean = false,
) {
  val activeUs: Double get() = if (kind == "none") 0.0 else durationUs.toDouble()

  companion object {
    fun parse(json: JSONObject) = EngineTextAnimation(
      kind = json.getString("kind"),
      durationUs = json.getDouble("durationUs").toLong(),
      byWord = json.optString("unit") == "word",
      cursor = json.optBoolean("cursor", false),
    )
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
  var rotation = 0.0
  var blur = 0.0
  var glow = 0.0
  var wave = 0.0
  var wavePhase = 0.0
  var revealFraction = 1.0
  var revealBy = "letter"
  var cursor = false

  fun evaluate(text: EngineText, timeUs: Long) {
    opacity = 1.0
    dx = 0.0
    dy = 0.0
    scale = 1.0
    rotation = 0.0
    blur = 0.0
    glow = 0.0
    wave = 0.0
    wavePhase = 0.0
    revealFraction = 1.0
    revealBy = "letter"
    val inUs = text.animInWindowUs
    val outUs = text.animOutWindowUs
    apply(text.animIn, progress((timeUs - text.startUs).toDouble(), inUs), 1)
    apply(text.animOut, progress((text.endUs - timeUs).toDouble(), outUs), -1)
    text.animLoop.apply(this, timeUs.toDouble(), text.startUs + inUs, text.endUs - outUs)
    cursor = text.showsCursorAt(timeUs)
  }

  private fun apply(animation: EngineTextAnimation, p: Double, direction: Int) {
    if (p >= 1) return
    val eased = 1 - (1 - p) * (1 - p) * (1 - p)
    val away = (1 - eased) * SLIDE_DISTANCE * direction
    when (animation.kind) {
      "fade" -> opacity *= p
      "slideUp", "slideDown" -> {
        opacity *= eased
        dy += if (animation.kind == "slideUp") away else -away
      }
      "slideLeft", "slideRight" -> {
        opacity *= eased
        dx += if (animation.kind == "slideLeft") away else -away
      }
      "pop" -> {
        val q = p - 1
        opacity *= min(1.0, p * 3)
        scale *= max(0.01, 1 + 2.70158 * q * q * q + 1.70158 * q * q)
      }
      "zoom" -> {
        opacity *= min(1.0, p * 2)
        scale *= ZOOM_FROM + (1 - ZOOM_FROM) * eased
      }
      "bounce" -> {
        opacity *= min(1.0, p * 4)
        dy -= (1 - bounceOut(p)) * BOUNCE_HEIGHT
      }
      "blur" -> {
        opacity *= p
        blur = (1 - p) * BLUR_RADIUS
      }
      "spin" -> {
        opacity *= min(1.0, p * 2)
        rotation -= direction * (1 - eased) * SPIN_DEGREES
        scale *= 0.5 + 0.5 * eased
      }
      "glow" -> {
        opacity *= min(1.0, p * 2)
        glow = 1 - p
      }
      "typewriter" -> {
        revealFraction = p
        revealBy = if (animation.byWord) "word" else "letter"
      }
      "words" -> {
        revealFraction = p
        revealBy = "wordFade"
      }
    }
  }

  companion object {
    private const val SLIDE_DISTANCE = 0.1
    private const val BOUNCE_HEIGHT = 0.15
    private const val ZOOM_FROM = 0.3
    private const val SPIN_DEGREES = 180.0
    private const val BLUR_RADIUS = 0.5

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

private fun EngineText.has(vararg kinds: String) = animIn.kind in kinds || animOut.kind in kinds

val EngineText.isAnimated: Boolean get() = animInWindowUs > 0 || animOutWindowUs > 0 || animLoop.moves

val EngineText.isRevealed: Boolean get() = has("typewriter", "words")

val EngineText.isGlowing: Boolean get() = has("glow") || animLoop.kind == "glow"

val EngineText.effectMargin: Float
  get() = when {
    isGlowing || has("blur") -> 0.6f
    animLoop.kind == "wave" -> 0.2f
    else -> 0f
  }

private val EngineText.animationFit: Double
  get() {
    val totalUs = animIn.activeUs + animOut.activeUs
    val lengthUs = max(0L, endUs - startUs).toDouble()
    return if (totalUs > lengthUs) lengthUs / totalUs else 1.0
  }

val EngineText.animInWindowUs: Double get() = animIn.activeUs * animationFit

val EngineText.animOutWindowUs: Double get() = animOut.activeUs * animationFit
