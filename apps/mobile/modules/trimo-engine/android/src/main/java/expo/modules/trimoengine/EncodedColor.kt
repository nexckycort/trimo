package expo.modules.trimoengine

import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.util.UnstableApi
import kotlin.math.abs

@OptIn(UnstableApi::class)
internal data class EncodedColor(val y: Int, val u: Int, val v: Int, val declaredSpace: Int) {
  val isTruthful get() = matrixSpace() == declaredSpace

  fun matrixSpace(): Int? = SPACES.firstOrNull { space ->
    val expected = limitedRange(space)
    abs(y - expected[0]) <= TOLERANCE && abs(u - expected[1]) <= TOLERANCE && abs(v - expected[2]) <= TOLERANCE
  }

  companion object {
    const val RED = 255 / 255f
    const val GREEN = 59 / 255f
    const val BLUE = 92 / 255f

    val SPACES = listOf(C.COLOR_SPACE_BT709, C.COLOR_SPACE_BT601)

    private const val TOLERANCE = 4f

    fun truthfulSpace(requested: Int, encode: (space: Int) -> EncodedColor?): Int =
      (listOf(requested) + (SPACES - requested)).firstOrNull { encode(it)?.isTruthful == true } ?: requested

    private fun limitedRange(space: Int): FloatArray {
      val kr = if (space == C.COLOR_SPACE_BT709) 0.2126f else 0.299f
      val kb = if (space == C.COLOR_SPACE_BT709) 0.0722f else 0.114f
      val luma = kr * RED + (1 - kr - kb) * GREEN + kb * BLUE
      return floatArrayOf(
        16 + 219 * luma,
        128 + 112 * (BLUE - luma) / (1 - kb),
        128 + 112 * (RED - luma) / (1 - kr),
      )
    }
  }
}
