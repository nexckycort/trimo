package expo.modules.trimoengine

import androidx.media3.common.C
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class EncodedColorTest {
  @Test
  fun `the samples tell which matrix encoded them`() {
    assertEquals(C.COLOR_SPACE_BT709, color(BT709, C.COLOR_SPACE_BT709).matrixSpace())
    assertEquals(C.COLOR_SPACE_BT601, color(SNAPDRAGON_888, C.COLOR_SPACE_BT709).matrixSpace())
    assertNull(color(BT709_FULL_RANGE, C.COLOR_SPACE_BT709).matrixSpace())
  }

  @Test
  fun `an encoder that honors the request keeps it after one probe`() {
    val asked = mutableListOf<Int>()
    val space = EncodedColor.truthfulSpace(C.COLOR_SPACE_BT709) {
      asked += it
      color(if (it == C.COLOR_SPACE_BT709) BT709 else SNAPDRAGON_888, it)
    }
    assertEquals(C.COLOR_SPACE_BT709, space)
    assertEquals(listOf(C.COLOR_SPACE_BT709), asked)
  }

  @Test
  fun `an encoder stuck on one matrix is asked for the space it writes`() {
    assertEquals(C.COLOR_SPACE_BT601, EncodedColor.truthfulSpace(C.COLOR_SPACE_BT709) { color(SNAPDRAGON_888, it) })
    assertEquals(C.COLOR_SPACE_BT709, EncodedColor.truthfulSpace(C.COLOR_SPACE_BT601) { color(BT709, it) })
  }

  @Test
  fun `the request stays when no space can be labelled truthfully`() {
    assertEquals(C.COLOR_SPACE_BT709, EncodedColor.truthfulSpace(C.COLOR_SPACE_BT709) { null })
    assertEquals(
      C.COLOR_SPACE_BT709,
      EncodedColor.truthfulSpace(C.COLOR_SPACE_BT709) { color(SNAPDRAGON_888, C.COLOR_SPACE_BT709) },
    )
  }

  private fun color(samples: Triple<Int, Int, Int>, declaredSpace: Int) =
    EncodedColor(samples.first, samples.second, samples.third, declaredSpace)

  private companion object {
    val SNAPDRAGON_888 = Triple(120, 114, 212)
    val BT709 = Triple(104, 123, 213)
    val BT709_FULL_RANGE = Triple(103, 122, 225)
  }
}
