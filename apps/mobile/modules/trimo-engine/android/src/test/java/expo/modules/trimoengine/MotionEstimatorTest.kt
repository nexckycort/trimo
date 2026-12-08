package expo.modules.trimoengine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.sin
import kotlin.random.Random

class MotionEstimatorTest {
  private val width = 320
  private val height = 180
  private val minConfidence = 0.5f

  @Test
  fun `a camera panning right and down comes back within 5 percent as negative dx and dy`() {
    val motion = estimate(Similarity(dx = -0.02, dy = -0.01))
    assertWithin(-0.02, motion[0])
    assertWithin(-0.01, motion[1])
    assertEquals(0.0, motion[2].toDouble(), 2e-4)
    assertEquals(1.0, motion[3].toDouble(), 2e-4)
  }

  @Test
  fun `a clockwise turn and a zoom in come back with positive signs`() {
    val motion = estimate(Similarity(rotation = 0.02, scale = 1.03, dx = 0.005))
    assertWithin(0.02, motion[2])
    assertWithin(0.03, motion[3] - 1f)
    assertWithin(0.005, motion[0])
  }

  @Test
  fun `a large shake still converges`() {
    val motion = estimate(Similarity(dx = 0.06, dy = -0.05, rotation = -0.01))
    assertWithin(0.06, motion[0])
    assertWithin(-0.05, motion[1])
    assertWithin(-0.01, motion[2])
  }

  @Test
  fun `an exposure change is not read as motion`() {
    val motion = estimate(Similarity(gain = 1.15, offset = -6.0))
    assertEquals(0.0, motion[0].toDouble(), 2e-4)
    assertEquals(0.0, motion[1].toDouble(), 2e-4)
    assertEquals(0.0, motion[2].toDouble(), 2e-4)
    assertEquals(1.0, motion[3].toDouble(), 2e-4)
  }

  @Test
  fun `a shake under an exposure change comes back within 5 percent`() {
    val motion = estimate(Similarity(dx = 0.015, dy = -0.012, rotation = 0.01, gain = 0.85, offset = 10.0))
    assertWithin(0.015, motion[0])
    assertWithin(-0.012, motion[1])
    assertWithin(0.01, motion[2])
  }

  @Test
  fun `a turn without zoom keeps the scale at 1`() {
    val motion = estimate(Similarity(rotation = 0.015, dx = 0.01))
    assertEquals(1f, motion[3], 0f)
    assertWithin(0.015, motion[2])
  }

  @Test
  fun `a good fit is trusted and not a cut`() {
    val estimator = MotionEstimator(width, height)
    render(estimator.frame, Similarity())
    estimator.estimate(FloatArray(4))
    render(estimator.frame, Similarity(dx = 0.01, rotation = 0.005))
    assertTrue(estimator.estimate(FloatArray(4)))
    assertTrue(estimator.confidence > 0.9f)
    assertFalse(estimator.cut)
  }

  @Test
  fun `a noisy frame the fit still trusts is confident enough for smoothing to use`() {
    val estimator = MotionEstimator(width, height)
    val noise = Random(7)
    render(estimator.frame, Similarity())
    estimator.estimate(FloatArray(4))
    render(estimator.frame, Similarity(dx = 0.01))
    for (index in estimator.frame.indices) estimator.frame[index] += noise.nextFloat() * 120f - 60f
    val motion = FloatArray(4)
    assertTrue(estimator.estimate(motion))
    assertTrue(estimator.confidence >= minConfidence)
    assertEquals(0.01, motion[0].toDouble(), 0.002)
  }

  @Test
  fun `a scene change is a cut with no confidence`() {
    val estimator = MotionEstimator(width, height)
    val motion = FloatArray(4)
    render(estimator.frame, Similarity())
    estimator.estimate(motion)
    for (y in 0 until height) {
      for (x in 0 until width) estimator.frame[y * width + x] = (128 + 60 * sin(x * 1.7 + y * 0.3) * cos(y * 1.1 - x * 0.2)).toFloat()
    }
    assertFalse(estimator.estimate(motion))
    assertTrue(estimator.cut)
    assertEquals(0f, estimator.confidence, 0f)
    assertTrue(motion.contentEquals(floatArrayOf(0f, 0f, 0f, 1f)))
  }

  @Test
  fun `a flat frame is the identity`() {
    val estimator = MotionEstimator(width, height)
    val motion = FloatArray(4)
    estimator.frame.fill(90f)
    estimator.estimate(motion)
    estimator.frame.fill(90f)
    assertFalse(estimator.estimate(motion))
    assertTrue(motion.contentEquals(floatArrayOf(0f, 0f, 0f, 1f)))
    assertEquals(0f, estimator.confidence, 0f)
    assertFalse(estimator.cut)
  }

  @Test
  fun `the first frame is the identity`() {
    val estimator = MotionEstimator(width, height)
    render(estimator.frame, Similarity())
    val motion = FloatArray(4) { 7f }
    assertFalse(estimator.estimate(motion))
    assertTrue(motion.contentEquals(floatArrayOf(0f, 0f, 0f, 1f)))
  }

  private fun estimate(similarity: Similarity): FloatArray {
    val estimator = MotionEstimator(width, height)
    val motion = FloatArray(4)
    render(estimator.frame, Similarity())
    estimator.estimate(motion)
    render(estimator.frame, similarity)
    assertTrue(estimator.estimate(motion))
    return motion
  }

  private fun assertWithin(expected: Double, actual: Float) {
    assertEquals(expected, actual.toDouble(), abs(expected) * 0.05)
  }

  private data class Similarity(
    val dx: Double = 0.0,
    val dy: Double = 0.0,
    val rotation: Double = 0.0,
    val scale: Double = 1.0,
    val gain: Double = 1.0,
    val offset: Double = 0.0,
  )

  // Frame i shows at p' the scene point the first frame shows at p, with p' = c + scale · R(rotation) · (p − c) + (dx · width, dy · height).
  private fun render(out: FloatArray, motion: Similarity) {
    val cx = (width - 1) / 2.0
    val cy = (height - 1) / 2.0
    val cosine = cos(motion.rotation)
    val sine = sin(motion.rotation)
    for (y in 0 until height) {
      for (x in 0 until width) {
        val qx = x - cx - motion.dx * width
        val qy = y - cy - motion.dy * height
        val px = (cosine * qx + sine * qy) / motion.scale + cx
        val py = (-sine * qx + cosine * qy) / motion.scale + cy
        out[y * width + x] = (motion.gain * scene(px, py) + motion.offset).toFloat()
      }
    }
  }

  private fun scene(x: Double, y: Double) =
    128 + 40 * sin(x / 9.0 + y / 23.0) + 30 * cos(y / 7.0 - x / 31.0) + 25 * sin((x + 2 * y) / 13.0) * cos(x / 17.0)
}
