package expo.modules.trimoengine

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Test

class MotionTrackTest {
  private val codedWidth = 4
  private val codedHeight = 2
  private val luma = ByteArray(codedWidth * codedHeight) { (it * 10).toByte() }

  @Test
  fun `a frame keeps its orientation without rotation`() {
    assertArrayEquals(floatArrayOf(0f, 10f, 20f, 30f, 40f, 50f, 60f, 70f), scaled(0), 0f)
  }

  @Test
  fun `a frame rotated 90 degrees is turned upright clockwise`() {
    assertArrayEquals(floatArrayOf(40f, 0f, 50f, 10f, 60f, 20f, 70f, 30f), scaled(90), 0f)
  }

  @Test
  fun `a frame rotated 180 and 270 degrees is turned upright`() {
    assertArrayEquals(floatArrayOf(70f, 60f, 50f, 40f, 30f, 20f, 10f, 0f), scaled(180), 0f)
    assertArrayEquals(floatArrayOf(30f, 70f, 20f, 60f, 10f, 50f, 0f, 40f), scaled(270), 0f)
  }

  @Test
  fun `a large frame is averaged down to 320 px on its long side`() {
    val scaler = LumaScaler(1280, 720, 90)
    assertEquals(180, scaler.width)
    assertEquals(320, scaler.height)
    val rowStride = 1280 + 64
    val frame = ByteArray(rowStride * 720) { if ((it % rowStride) % 8 < 4) 0 else 100 }
    val out = FloatArray(180 * 320)
    scaler.scale(frame, 0, rowStride, 1, out)
    assertEquals(0f, out[0], 0f)
    assertEquals(100f, out[180], 0f)
  }

  @Test
  fun `the track starts with the identity and writes the documented JSON`() {
    val track = MotionTrackBuilder(320, 180)
    track.add(0L, floatArrayOf(0.5f, 0.5f, 0.5f, 2f), 0.2f, true)
    track.add(33_333L, floatArrayOf(-0.0021f, 0.0009f, 0.0006f, 1.0003f), 0.93f, false)
    track.add(66_667L, floatArrayOf(0f, 0f, 0f, 1f), 0f, true)
    assertEquals(
      """{"version":2,"width":320,"height":180,"timesUs":[0,33333,66667],"dx":[0,-0.0021,0],"dy":[0,0.0009,0],"rotation":[0,0.0006,0],"scale":[1,1.0003,1],"confidence":[1,0.93,0],"cut":[false,false,true]}""",
      track.toJson(),
    )
  }

  private fun scaled(rotation: Int): FloatArray {
    val scaler = LumaScaler(codedWidth, codedHeight, rotation)
    return FloatArray(codedWidth * codedHeight).also { scaler.scale(luma, 0, codedWidth, 1, it) }
  }
}
