package expo.modules.trimoengine

import java.io.File
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.log10
import kotlin.math.sin
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class LoudnessMeterTest {
  private val cases = File("../fixtures/loudness-parity.txt").readLines().filter { it.isNotBlank() }

  @Test
  fun `the fixture is there`() {
    assertTrue(cases.size >= 6)
  }

  @Test
  fun `every fixture signal reads like the TypeScript meter`() {
    cases.forEach { line ->
      val fields = line.split("|")
      val name = fields[1]
      val rate = fields[2].toInt()
      val reading = LoudnessMeter(2, rate.toDouble()).run {
        val samples = samples(rate, fields[4])
        add(samples, samples.size)
        finish()
      }
      assertClose(name, fields[5], reading.integratedLufs)
      assertClose(name, fields[6], reading.truePeakDbtp)
      assertClose(name, fields[7], reading.loudnessRangeLu)
      val audible = reading.momentary.filter { it > 0 }
      assertEquals(name, fields[8].toInt(), audible.size)
      assertClose(name, fields[9], audible.maxOrNull()?.let { -0.691 + 10 * log10(it) })
    }
  }

  @Test
  fun `a quiet signal under the gate has no loudness`() {
    val meter = LoudnessMeter(2, 48_000.0)
    val quiet = FloatArray(48_000 * 2 * 2) { 0.00001f }
    meter.add(quiet, quiet.size)
    assertNull(meter.finish().integratedLufs)
  }

  @Test
  fun `a sound that stops mid block still reads`() {
    val meter = LoudnessMeter(2, 48_000.0)
    val tone = FloatArray(48_000 * 2) { (0.1 * sin(2 * PI * 1000 * (it / 2) / 48_000)).toFloat() }
    meter.add(tone, tone.size / 2 + 3)
    assertEquals(-20.0, meter.finish().truePeakDbtp!!, 0.1)
  }

  @Test
  fun `the final complete stereo frame contributes to the true peak`() {
    val meter = LoudnessMeter(2, 48_000.0)
    val samples = FloatArray(503)
    samples[501] = 0.1f
    samples[502] = 1f
    meter.add(samples, samples.size)
    assertEquals(-20.0, meter.finish().truePeakDbtp!!, 0.5)
  }

  private fun assertClose(name: String, expected: String, actual: Double?) {
    if (expected == "null") return assertNull(name, actual)
    assertNotNull(name, actual)
    assertTrue("$name: expected $expected but was $actual", abs(expected.toDouble() - actual!!) < TOLERANCE)
  }

  private fun samples(rate: Int, segments: String): FloatArray {
    val parts = segments.split(";").map { it.split(":") }
    val total = parts.sumOf { Math.round(it[3].toDouble() * rate).toInt() }
    val out = FloatArray(total * 2)
    var at = 0
    parts.forEach { (kind, hz, amplitude, seconds) ->
      val frames = Math.round(seconds.toDouble() * rate).toInt()
      var state = 12345
      for (n in 0 until frames) {
        val value = if (kind == "noise") {
          state = state * 1_664_525 + 1_013_904_223
          amplitude.toDouble() * (((state.toLong() and 0xFFFFFFFFL) / 4_294_967_296.0) * 2 - 1)
        } else {
          amplitude.toDouble() * sin(2 * PI * hz.toDouble() * n / rate)
        }
        out[at++] = value.toFloat()
        out[at++] = value.toFloat()
      }
    }
    return out
  }

  private companion object {
    const val TOLERANCE = 1e-3
  }
}
