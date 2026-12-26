package expo.modules.trimoengine

import org.junit.Assert.assertEquals
import org.junit.Test

class StillCardsTest {
  private val plain = EngineLook(EngineAdjust(0f, 0f, 0f, 0f, 0f, 0f), null, null, null)

  private fun overlay(id: Int, isImage: Boolean = true, startUs: Long = 0, run: EngineRun? = null) = EngineOverlay(
    id = "$id",
    uri = "file:///$id",
    isImage = isImage,
    startUs = startUs,
    inUs = 0,
    outUs = 10,
    sourceDurationUs = 0,
    width = 16,
    height = 9,
    transform = EngineTransform(0.5f, 0.5f, 0.5f, 0f, 1f),
    keyframes = Keyframes(LongArray(0), FloatArray(0), emptyArray(), 5),
    volume = 0f,
    look = plain,
    run = run,
  )

  @Test
  fun `a crowd of pictures above the videos is drawn together`() {
    val overlays = listOf(overlay(0, isImage = false)) + List(5) { overlay(it + 1) }
    assertEquals(1..5, StillCards.indicesIn(overlays))
  }

  @Test
  fun `a few pictures keep their own layers`() {
    assertEquals(IntRange.EMPTY, StillCards.indicesIn(List(4) { overlay(it) }))
  }

  @Test
  fun `pictures that follow each other are not a crowd`() {
    assertEquals(IntRange.EMPTY, StillCards.indicesIn(List(8) { overlay(it, startUs = it * 10L) }))
  }

  @Test
  fun `a picture that moves is always drawn here`() {
    val moving = overlay(0, run = EngineRun(listOf("file:///a", "file:///b"), 5))
    assertEquals(0..0, StillCards.indicesIn(listOf(moving)))
  }

  @Test
  fun `a picture below a video keeps its order`() {
    val overlays = List(6) { overlay(it) } + overlay(6, isImage = false)
    assertEquals(IntRange.EMPTY, StillCards.indicesIn(overlays))
  }

  @Test
  fun `no uniform is shared by both shaders, whose precisions differ`() {
    val uniform = Regex("uniform \\w+ (\\w+);")
    val (vertex, fragment) = listOf(StillCardsShaders.VERTEX, StillCardsShaders.FRAGMENT)
      .map { shader -> uniform.findAll(shader).map { it.groupValues[1] }.toSet() }
    assertEquals(emptySet<String>(), vertex intersect fragment)
  }
}
