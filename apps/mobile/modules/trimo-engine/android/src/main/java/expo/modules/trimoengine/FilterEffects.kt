package expo.modules.trimoengine

import android.opengl.Matrix
import androidx.annotation.OptIn
import androidx.media3.common.Effect
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.Contrast
import androidx.media3.effect.RgbAdjustment
import androidx.media3.effect.RgbMatrix

@OptIn(UnstableApi::class)
object FilterEffects {
  fun forSegment(segment: EngineSegment): List<Effect> {
    val filter = segment.filter ?: return emptyList()
    if (filter.intensity <= 0f) return emptyList()
    val matrix = byKind[filter.kind] ?: return emptyList()
    return listOf(ColorMatrix(mixed(matrix, filter.intensity)))
  }

  fun forTimeline(filters: List<EngineFilterSegment>): List<Effect> {
    val timed = filters.mapNotNull { filter ->
      byKind[filter.kind]?.let { TimedFilter(filter.startUs, filter.endUs, mixed(it, filter.intensity)) }
    }
    return if (timed.isEmpty()) emptyList() else listOf(TimedColorMatrix(timed))
  }

  private val byKind: Map<String, FloatArray> = mapOf(
    "mono" to saturation(0f),
    "sepia" to floatArrayOf(
      0.393f, 0.349f, 0.272f, 0f,
      0.769f, 0.686f, 0.534f, 0f,
      0.189f, 0.168f, 0.131f, 0f,
      0f, 0f, 0f, 1f,
    ),
    "vivid" to then(saturation(1.4f), Contrast(0.06f).getMatrix(0L, false)),
    "warm" to RgbAdjustment.Builder().setRedScale(1.08f).setBlueScale(0.86f).build().getMatrix(0L, false),
    "cool" to RgbAdjustment.Builder().setRedScale(0.88f).setBlueScale(1.1f).build().getMatrix(0L, false),
    "fade" to then(saturation(0.7f), Contrast(-0.15f).getMatrix(0L, false)),
  )

  private fun mixed(matrix: FloatArray, intensity: Float): FloatArray {
    if (intensity >= 1f) return matrix
    return FloatArray(16) { index ->
      val identity = if (index % 5 == 0) 1f else 0f
      identity + (matrix[index] - identity) * intensity
    }
  }

  private fun then(first: FloatArray, second: FloatArray): FloatArray {
    val result = FloatArray(16)
    Matrix.multiplyMM(result, 0, second, 0, first, 0)
    return result
  }

  private fun saturation(amount: Float): FloatArray {
    val luma = floatArrayOf(0.2126f, 0.7152f, 0.0722f)
    val matrix = FloatArray(16)
    for (column in 0..2) {
      for (row in 0..2) {
        matrix[column * 4 + row] = (1 - amount) * luma[column] + (if (row == column) amount else 0f)
      }
    }
    matrix[15] = 1f
    return matrix
  }
}

@OptIn(UnstableApi::class)
private class ColorMatrix(private val matrix: FloatArray) : RgbMatrix {
  override fun getMatrix(presentationTimeUs: Long, useHdr: Boolean): FloatArray = matrix
}

private class TimedFilter(val startUs: Long, val endUs: Long, val matrix: FloatArray)

@OptIn(UnstableApi::class)
private class TimedColorMatrix(private val filters: List<TimedFilter>) : RgbMatrix {
  private val identity = FloatArray(16).also { Matrix.setIdentityM(it, 0) }
  private val blended = FloatArray(16)
  private val scratch = FloatArray(16)

  override fun getMatrix(presentationTimeUs: Long, useHdr: Boolean): FloatArray {
    var result = identity
    for (filter in filters) {
      if (presentationTimeUs < filter.startUs || presentationTimeUs >= filter.endUs) continue
      if (result === identity) {
        result = filter.matrix
        continue
      }
      Matrix.multiplyMM(scratch, 0, filter.matrix, 0, result, 0)
      scratch.copyInto(blended)
      result = blended
    }
    return result
  }
}
