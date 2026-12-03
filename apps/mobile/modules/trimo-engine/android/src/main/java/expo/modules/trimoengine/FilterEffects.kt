package expo.modules.trimoengine

import androidx.annotation.OptIn
import androidx.media3.common.Effect
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.Contrast
import androidx.media3.effect.RgbAdjustment
import androidx.media3.effect.RgbMatrix

@OptIn(UnstableApi::class)
object FilterEffects {
  fun forSegment(segment: EngineSegment): List<Effect> = segment.filter?.let { byKind[it] }.orEmpty()

  private val byKind: Map<String, List<Effect>> = mapOf(
    "mono" to listOf(saturation(0f)),
    "sepia" to listOf(
      ColorMatrix(
        floatArrayOf(
          0.393f, 0.349f, 0.272f, 0f,
          0.769f, 0.686f, 0.534f, 0f,
          0.189f, 0.168f, 0.131f, 0f,
          0f, 0f, 0f, 1f,
        ),
      ),
    ),
    "vivid" to listOf(saturation(1.4f), Contrast(0.12f)),
    "warm" to listOf(RgbAdjustment.Builder().setRedScale(1.08f).setBlueScale(0.86f).build()),
    "cool" to listOf(RgbAdjustment.Builder().setRedScale(0.88f).setBlueScale(1.1f).build()),
    "fade" to listOf(saturation(0.7f), Contrast(-0.25f)),
  )

  private fun saturation(amount: Float): RgbMatrix {
    val luma = floatArrayOf(0.2126f, 0.7152f, 0.0722f)
    val matrix = FloatArray(16)
    for (column in 0..2) {
      for (row in 0..2) {
        matrix[column * 4 + row] = (1 - amount) * luma[column] + (if (row == column) amount else 0f)
      }
    }
    matrix[15] = 1f
    return ColorMatrix(matrix)
  }
}

@OptIn(UnstableApi::class)
private class ColorMatrix(private val matrix: FloatArray) : RgbMatrix {
  override fun getMatrix(presentationTimeUs: Long, useHdr: Boolean): FloatArray = matrix
}
