package expo.modules.trimoengine

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class TextAnimationTest {
  private val cases = JSONArray(File("../../../../../packages/core/fixtures/text-animation/cases.json").readText()).objects()

  private fun textOf(case: JSONObject) = EngineText(
    id = "text",
    text = "text",
    startUs = case.getLong("startUs"),
    endUs = case.getLong("endUs"),
    x = 0f,
    y = 0f,
    size = 1f,
    color = 0,
    background = false,
    keyframes = Keyframes(LongArray(0), FloatArray(0), emptyArray(), 3),
    font = "",
    align = "center",
    stroke = null,
    shadow = false,
    animIn = EngineTextAnimation.parse(case.getJSONObject("animIn")),
    animOut = EngineTextAnimation.parse(case.getJSONObject("animOut")),
    animLoop = case.optJSONObject("animLoop")?.let(EngineTextLoop::parse) ?: EngineTextLoop.NONE,
    rotation = 0f,
    spans = emptyList(),
  )

  @Test
  fun `every shared case gives the state the other engines give`() {
    assertTrue(cases.size >= 26)
    val state = TextAnimationState()
    cases.forEach { case ->
      val text = textOf(case)
      case.getJSONArray("samples").objects().forEach { sample ->
        val timeUs = sample.getLong("timeUs")
        val expected = sample.getJSONObject("expected")
        val at = "${case.getString("name")} at $timeUs"
        state.evaluate(text, timeUs)
        assertArrayEquals(
          at,
          NUMBERS.map(expected::getDouble).toDoubleArray(),
          doubleArrayOf(
            state.opacity, state.dx, state.dy, state.scale, state.rotation,
            state.blur, state.glow, state.wave, state.wavePhase, state.revealFraction,
          ),
          0.0001,
        )
        assertEquals(at, expected.getString("revealBy"), state.revealBy)
        assertEquals(at, expected.getBoolean("cursor"), state.cursor)
      }
    }
  }

  @Test
  fun `a reveal by letters ignores line breaks and never passes the end`() {
    val ends = RevealCut.wordEnds("one two\nsix")
    assertArrayEquals(intArrayOf(3, 7, 10), ends)
    val cut = RevealCut()
    cut.set(0.55, "letter", 10, ends)
    assertEquals(5, cut.shown)
    cut.set(1.0, "letter", 10, ends)
    assertEquals(10, cut.shown)
  }

  @Test
  fun `a reveal by words shows whole words and fades the next one`() {
    val ends = RevealCut.wordEnds("one two\nsix")
    val cut = RevealCut()
    cut.set(0.5, "word", 10, ends)
    assertEquals(3 to 3, cut.shown to cut.next)
    cut.set(0.5, "wordFade", 10, ends)
    assertEquals(3 to 7, cut.shown to cut.next)
    assertEquals(0.5, cut.nextOpacity, 0.0001)
  }

  private companion object {
    val NUMBERS = listOf(
      "opacity", "dx", "dy", "scale", "rotation", "blur", "glow", "wave", "wavePhase", "revealFraction",
    )
  }
}

private fun JSONArray.objects() = (0 until length()).map(::getJSONObject)
