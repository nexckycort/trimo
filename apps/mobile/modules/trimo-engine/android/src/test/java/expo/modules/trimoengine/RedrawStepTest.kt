package expo.modules.trimoengine

import org.junit.Assert.assertEquals
import org.junit.Test

class RedrawStepTest {
  @Test
  fun `a redraw steps forward so items starting at the playhead stay visible`() {
    assertEquals(4224L, RedrawStep().targetMs(4223L, 8000L))
  }

  @Test
  fun `the next redraw steps back to where the playhead is`() {
    val step = RedrawStep()
    step.targetMs(4223L, 8000L)
    assertEquals(4223L, step.targetMs(4224L, 8000L))
    assertEquals(4224L, step.targetMs(4223L, 8000L))
  }

  @Test
  fun `at the end of the timeline a redraw steps back`() {
    val step = RedrawStep()
    assertEquals(7999L, step.targetMs(8000L, 8000L))
    assertEquals(8000L, step.targetMs(7999L, 8000L))
  }

  @Test
  fun `a redraw after the player moved starts from the new position`() {
    val step = RedrawStep()
    step.targetMs(1000L, 8000L)
    assertEquals(2501L, step.targetMs(2500L, 8000L))
  }

  @Test
  fun `sub-millisecond timelines never seek before zero`() {
    val step = RedrawStep()
    assertEquals(0L, step.targetMs(0L, 0L))
    assertEquals(0L, step.targetMs(0L, 0L))
  }

  @Test
  fun `shortening the timeline discards an unreachable redraw origin`() {
    val step = RedrawStep()
    assertEquals(7999L, step.targetMs(8000L, 8000L))
    assertEquals(2999L, step.targetMs(7999L, 3000L))
    assertEquals(3000L, step.targetMs(2999L, 3000L))
  }

  @Test
  fun `a reset forgets the step`() {
    val step = RedrawStep()
    step.targetMs(1000L, 8000L)
    step.reset()
    assertEquals(1002L, step.targetMs(1001L, 8000L))
  }
}
