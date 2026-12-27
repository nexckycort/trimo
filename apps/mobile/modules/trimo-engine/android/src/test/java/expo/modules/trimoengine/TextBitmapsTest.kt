package expo.modules.trimoengine

import androidx.annotation.OptIn
import androidx.media3.common.util.Size
import androidx.media3.common.util.UnstableApi
import org.junit.Assert.assertEquals
import org.junit.Test

@OptIn(UnstableApi::class)
class TextBitmapsTest {
  private val size = Size(720, 1280)
  private val drawn = mutableListOf<String>()
  private val bitmaps = TextBitmaps(budgetBytes = 30, textOf = { text: EngineText -> text }, bytesOf = { _: String -> 10L }) { text, _ ->
    text.id.also(drawn::add)
  }

  private fun entry(id: String, startUs: Long, endUs: Long) = EngineText(
    id = id,
    text = id,
    startUs = startUs,
    endUs = endUs,
    x = 0f,
    y = 0f,
    size = 1f,
    color = 0,
    box = null,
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

  private fun captions(count: Int) = List(count) { entry("$it", it * 10L, it * 10L + 10) }

  @Test
  fun `a text is drawn once while it stays on screen`() {
    val caption = entry("a", 0, 10)
    repeat(5) { assertEquals("a", bitmaps.of(caption, size)) }
    assertEquals(listOf("a"), drawn)
  }

  @Test
  fun `playing through many captions keeps only the budget`() {
    val captions = captions(100)
    captions.forEach { bitmaps.of(it, size) }
    assertEquals(30L, bitmaps.bytes)
    assertEquals(100, drawn.size)
    captions.takeLast(3).forEach { bitmaps.of(it, size) }
    assertEquals(100, drawn.size)
    bitmaps.of(captions.first(), size)
    assertEquals("0", drawn.last())
  }

  @Test
  fun `texts on screen together are never drawn twice even over the budget`() {
    val together = List(8) { entry("$it", it.toLong(), 100) }
    repeat(5) { together.forEach { bitmaps.of(it, size) } }
    assertEquals(together.map { it.id }, drawn)
    assertEquals(80L, bitmaps.bytes)
  }

  @Test
  fun `another frame size replaces the bitmap`() {
    val caption = entry("a", 0, 10)
    bitmaps.of(caption, size)
    bitmaps.of(caption, Size(1080, 1920))
    assertEquals(listOf("a", "a"), drawn)
    assertEquals(10L, bitmaps.bytes)
  }

  @Test
  fun `an edit frees the texts it replaced and keeps the others`() {
    val (kept, replaced) = captions(2)
    listOf(kept, replaced).forEach { bitmaps.of(it, size) }
    bitmaps.retain(setOf(kept))
    assertEquals(10L, bitmaps.bytes)
    bitmaps.of(kept, size)
    assertEquals(listOf("0", "1"), drawn)
  }
}
