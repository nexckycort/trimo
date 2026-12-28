package expo.modules.trimoengine

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ExportStallTest {
  private val stall = ExportStall(1_000)

  @Test
  fun `an export that stops writing is stalled once the limit passes`() {
    stall.sampleWritten()
    assertFalse(stall.isStalled(50_000))
    assertFalse(stall.isStalled(50_900))
    assertTrue(stall.isStalled(51_000))
    assertFalse(stall.wasFrozen(51_000))
  }

  @Test
  fun `every written sample starts the count again`() {
    (0..100L).forEach { check ->
      stall.sampleWritten()
      assertFalse(stall.isStalled(50_000 + check * 900))
    }
  }

  @Test
  fun `the time an app spent frozen does not count as a stall`() {
    val patient = ExportStall(25_000)
    patient.sampleWritten()
    assertFalse(patient.isStalled(50_000))
    assertFalse(patient.isStalled(50_000 + 3_600_000))
    assertFalse(patient.isStalled(50_000 + 7_200_000))
  }

  @Test
  fun `a long gap between checks is remembered as a freeze`() {
    assertFalse(stall.wasFrozen(50_000))
    assertFalse(stall.wasFrozen(50_200))
    assertTrue(stall.wasFrozen(110_200))
    stall.sampleWritten()
    assertTrue(stall.wasFrozen(110_400))
  }
}
