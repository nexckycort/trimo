package expo.modules.trimoengine

import org.json.JSONObject
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

data class EngineTextLoop(val kind: String, val speed: Double) {
  val moves: Boolean get() = kind in MOVING

  fun apply(state: TextAnimationState, timeUs: Double, fromUs: Double, toUs: Double) {
    val periodUs = PERIODS_US[kind] ?: return
    if (timeUs <= fromUs || timeUs >= toUs) return
    val rampUs = min(RAMP_US, (toUs - fromUs) / 2)
    val strength = min(1.0, min((timeUs - fromUs) / rampUs, (toUs - timeUs) / rampUs))
    val turn = (timeUs - fromUs) * speed / periodUs * 2 * PI
    val swell = (1 - cos(turn)) / 2
    when (kind) {
      "pulse" -> state.scale *= 1 + strength * 0.08 * sin(turn)
      "float" -> state.dy += strength * 0.012 * sin(turn)
      "blink" -> state.opacity *= 1 - strength * 0.85 * swell
      "shake" -> {
        state.dx += strength * 0.004 * sin(turn)
        state.dy += strength * 0.003 * sin(turn * 1.37)
        state.rotation += strength * 1.5 * sin(turn * 0.71)
      }
      "bounce" -> state.dy -= strength * 0.04 * abs(sin(turn / 2))
      "wave" -> {
        state.wave = strength
        state.wavePhase = turn
      }
      "glow" -> state.glow = max(state.glow, strength * swell)
    }
  }

  companion object {
    private const val RAMP_US = 200_000.0
    private val MOVING = setOf("pulse", "float", "blink", "shake", "bounce")
    private val PERIODS_US = mapOf(
      "pulse" to 1_200_000.0,
      "float" to 3_000_000.0,
      "blink" to 1_000_000.0,
      "shake" to 160_000.0,
      "bounce" to 800_000.0,
      "wave" to 1_600_000.0,
      "glow" to 1_500_000.0,
    )
    val NONE = EngineTextLoop("none", 1.0)

    fun parse(json: JSONObject) = EngineTextLoop(json.getString("kind"), json.getDouble("speed"))
  }
}

private const val CURSOR_BLINK_US = 500_000L

fun EngineText.showsCursorAt(timeUs: Long): Boolean {
  if (animOutWindowUs > 0 && timeUs >= endUs - animOutWindowUs) return animOut.kind == "typewriter" && animOut.cursor
  if (animIn.kind != "typewriter" || !animIn.cursor) return false
  val idleUs = timeUs - startUs - animInWindowUs
  return idleUs < 0 || idleUs % (CURSOR_BLINK_US * 2) >= CURSOR_BLINK_US
}
