package expo.modules.trimoengine

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import kotlin.math.cos
import kotlin.math.sin

class StabilizationTest {
  private val file = requireNotNull(
    Stabilization.of(
      1.1,
      longArrayOf(0L, 33_333L, 66_667L),
      floatArrayOf(0.01f, 0.03f, -0.01f),
      floatArrayOf(0f, -0.02f, 0.02f),
      floatArrayOf(0f, 0.01f, 0.03f),
      floatArrayOf(1f, 1.02f, 0.98f),
    ),
  )

  @Test
  fun `sampling takes the last sample shown at or before the frame`() {
    val out = FloatArray(4)
    file.sample(-50L, out)
    assertArrayEquals(floatArrayOf(0.01f, 0f, 0f, 1f), out, 0f)
    file.sample(33_333L - Stabilization.FRAME_TOLERANCE_US, out)
    assertArrayEquals(floatArrayOf(0.03f, -0.02f, 0.01f, 1.02f), out, 0f)
    file.sample(50_000L, out)
    assertArrayEquals(floatArrayOf(0.03f, -0.02f, 0.01f, 1.02f), out, 0f)
    file.sample(66_667L - Stabilization.FRAME_TOLERANCE_US, out)
    assertArrayEquals(floatArrayOf(-0.01f, 0.02f, 0.03f, 0.98f), out, 0f)
    file.sample(1_000_000L, out)
    assertArrayEquals(floatArrayOf(-0.01f, 0.02f, 0.03f, 0.98f), out, 0f)
  }

  @Test
  fun `an empty file is the identity`() {
    val out = FloatArray(4) { 9f }
    requireNotNull(Stabilization.of(1.0, LongArray(0), FloatArray(0), FloatArray(0), FloatArray(0), FloatArray(0))).sample(10L, out)
    assertArrayEquals(floatArrayOf(0f, 0f, 0f, 1f), out, 0f)
  }

  @Test
  fun `a file with misaligned or descending samples is rejected`() {
    assertNull(Stabilization.of(1.0, longArrayOf(0L, 10L), FloatArray(1), FloatArray(2), FloatArray(2), FloatArray(2) { 1f }))
    assertNull(Stabilization.of(1.0, longArrayOf(10L, 10L), FloatArray(2), FloatArray(2), FloatArray(2), FloatArray(2) { 1f }))
    assertNull(Stabilization.of(0.9, longArrayOf(0L), FloatArray(1), FloatArray(1), FloatArray(1), FloatArray(1) { 1f }))
    assertNull(Stabilization.of(1.0, longArrayOf(0L), FloatArray(1), FloatArray(1), FloatArray(1), FloatArray(1)))
  }

  @Test
  fun `the matrix samples the source where the ADR says`() {
    val width = 1920f
    val height = 1080f
    val correction = floatArrayOf(0.03f, -0.02f, 0.05f, 1.01f)
    val zoom = 1.12f
    val matrix = FloatArray(9)
    StabilizationMatrix.compute(correction, zoom, width, height, matrix)
    listOf(0f to 0f, 1f to 0f, 0.3f to 0.8f, 0.5f to 0.5f, 1f to 1f).forEach { (u, v) ->
      val px = u * width - width / 2 - correction[0] * width
      val py = (1 - v) * height - height / 2 - correction[1] * height
      val k = zoom * correction[3]
      val sx = width / 2 + (cos(correction[2]) * px + sin(correction[2]) * py) / k
      val sy = height / 2 + (-sin(correction[2]) * px + cos(correction[2]) * py) / k
      assertEquals(sx / width, matrix[0] * u + matrix[3] * v + matrix[6], 1e-5f)
      assertEquals(1 - sy / height, matrix[1] * u + matrix[4] * v + matrix[7], 1e-5f)
    }
  }

  @Test
  fun `no correction and no zoom is the identity matrix`() {
    val matrix = FloatArray(9)
    StabilizationMatrix.compute(floatArrayOf(0f, 0f, 0f, 1f), 1f, 1280f, 720f, matrix)
    val identity = FloatArray(9).also(StabilizationMatrix::identity)
    assertArrayEquals(identity, matrix, 1e-7f)
  }
}
