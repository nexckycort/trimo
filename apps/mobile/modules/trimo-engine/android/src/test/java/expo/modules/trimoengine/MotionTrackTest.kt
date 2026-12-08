package expo.modules.trimoengine

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.nio.file.Files
import kotlin.math.floor

class MotionTrackTest {
  private val codedWidth = 4
  private val codedHeight = 2
  private val luma = FloatArray(codedWidth * codedHeight) { it * 10f }
  private val still = floatArrayOf(0f, 0f, 0f, 1f)

  @Test
  fun `a frame keeps its orientation without rotation`() {
    assertArrayEquals(floatArrayOf(0f, 10f, 20f, 30f, 40f, 50f, 60f, 70f), upright(0), 0f)
  }

  @Test
  fun `a frame rotated 90 degrees is turned upright clockwise`() {
    assertArrayEquals(floatArrayOf(40f, 0f, 50f, 10f, 60f, 20f, 70f, 30f), upright(90), 0f)
  }

  @Test
  fun `a frame rotated 180 and 270 degrees is turned upright`() {
    assertArrayEquals(floatArrayOf(70f, 60f, 50f, 40f, 30f, 20f, 10f, 0f), upright(180), 0f)
    assertArrayEquals(floatArrayOf(30f, 70f, 20f, 60f, 10f, 50f, 0f, 40f), upright(270), 0f)
  }

  @Test
  fun `a large frame is analyzed at 320 px on its long side with enough taps to cover each pixel`() {
    val portrait = LumaSize(1280, 720, 90, rawLuma = true)
    assertEquals(180, portrait.width)
    assertEquals(320, portrait.height)
    assertEquals(4, portrait.taps)
    val uhd = LumaSize(3840, 2160, 0, rawLuma = true)
    assertEquals(320, uhd.width)
    assertEquals(180, uhd.height)
    assertEquals(12, uhd.taps)
    assertEquals(1, LumaSize(320, 180, 0, rawLuma = true).taps)
    assertEquals(2, LumaSize(1280, 720, 0, rawLuma = false).taps)
    assertEquals(6, LumaSize(3840, 2160, 0, rawLuma = false).taps)
  }

  @Test
  fun `with the YUV target the luma is the decoded Y plane, untouched by chroma`() {
    val shader = LumaShaders.fragment(LumaSize(1280, 720, 0, rawLuma = true))
    assertTrue("__samplerExternal2DY2YEXT" in shader)
    assertTrue("sum += texture(uTexture, at).r;" in shader)
    assertFalse("rgb" in shader)
    assertTrue("#version 300 es" in LumaShaders.vertex(LumaSize(1280, 720, 0, rawLuma = true)))
  }

  @Test
  fun `the track starts with the identity and writes the documented JSON`() {
    val track = MotionTrackBuilder(320, 180)
    track.add(0L, floatArrayOf(0.5f, 0.5f, 0.5f, 2f), 0.2f, true)
    track.add(33_333L, floatArrayOf(-0.0021f, 0.0009f, 0.0006f, 1.0003f), 0.93f, false)
    track.add(66_667L, still, 0f, true)
    assertEquals(
      """{"version":2,"width":320,"height":180,"timesUs":[0,33333,66667],"dx":[0,-0.0021,0],"dy":[0,0.0009,0],"rotation":[0,0.0006,0],"scale":[1,1.0003,1],"confidence":[1,0.93,0],"cut":[false,false,true]}""",
      json(track),
    )
  }

  @Test
  fun `writing replaces the track through a temporary file`() {
    val dir = Files.createTempDirectory("motion").toFile()
    val output = File(dir, "a.motion2-android2.json")
    val track = MotionTrackBuilder(320, 180).apply { add(0L, still, 1f, false) }
    track.write(output)
    assertEquals(json(track), output.readText())
    assertEquals(listOf(output.name), dir.list()?.toList())
    dir.deleteRecursively()
  }

  @Test
  fun `a write that cannot finish throws and leaves no temporary file`() {
    val dir = Files.createTempDirectory("motion").toFile()
    val output = File(dir, "a.motion2-android2.json").apply { mkdirs() }
    File(output, "taken").writeText("x")
    val track = MotionTrackBuilder(320, 180).apply { add(0L, still, 1f, false) }
    assertTrue(runCatching { track.write(output) }.isFailure)
    assertEquals(listOf(output.name), dir.list()?.toList())
    assertFalse(runCatching { track.write(File(dir, "missing/a.json")) }.isSuccess)
    dir.deleteRecursively()
  }

  private fun json(track: MotionTrackBuilder) = StringBuilder().also(track::writeTo).toString()

  private fun upright(rotation: Int): FloatArray {
    val size = LumaSize(codedWidth, codedHeight, rotation, rawLuma = true)
    val m = size.upright
    return FloatArray(size.width * size.height) { index ->
      val u = (index % size.width + 0.5f) / size.width
      val v = (index / size.width + 0.5f) / size.height
      val s = m[0] * u + m[3] * v + m[6]
      val t = m[1] * u + m[4] * v + m[7]
      luma[floor((1 - t) * codedHeight).toInt() * codedWidth + floor(s * codedWidth).toInt()]
    }
  }
}
