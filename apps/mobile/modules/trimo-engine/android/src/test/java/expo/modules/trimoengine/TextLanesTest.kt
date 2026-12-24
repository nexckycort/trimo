package expo.modules.trimoengine

import org.junit.Assert.assertEquals
import org.junit.Test

class TextLanesTest {
  private fun text(id: String, startUs: Long, endUs: Long) = EngineText(
    id = id,
    text = id,
    startUs = startUs,
    endUs = endUs,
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
    animIn = EngineTextAnimation("none", 0),
    animOut = EngineTextAnimation("none", 0),
    animLoop = EngineTextLoop.NONE,
    rotation = 0f,
    spans = emptyList(),
  )

  private fun lanes(vararg texts: EngineText) = TextOverlays.lanes(texts.toList()) { it }.map { lane -> lane.map(EngineText::id) }

  @Test
  fun `texts that follow each other share one lane in time order`() {
    assertEquals(listOf(listOf("a", "b", "c")), lanes(text("c", 20, 30), text("a", 0, 10), text("b", 10, 20)))
  }

  @Test
  fun `a text that overlaps takes the first lane that is free again`() {
    assertEquals(
      listOf(listOf("a", "d"), listOf("b", "e"), listOf("c")),
      lanes(text("a", 0, 10), text("b", 5, 12), text("c", 8, 30), text("d", 10, 20), text("e", 12, 15)),
    )
  }

  @Test
  fun `texts that start together keep the order they came in`() {
    assertEquals(listOf(listOf("a"), listOf("b"), listOf("c")), lanes(text("a", 0, 10), text("b", 0, 5), text("c", 0, 1)))
  }

  @Test
  fun `no texts need no lane`() {
    assertEquals(emptyList<List<String>>(), lanes())
  }
}
