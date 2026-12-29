package expo.modules.trimoengine

import org.junit.Assert.assertEquals
import org.junit.Test

class SeekDeadlineTest {
  private val deadline = SeekDeadline(120L)

  @Test
  fun `a stationary finger releases the last seek before the next drag interval`() {
    deadline.moved(100L)
    assertEquals(0L, deadline.dueAt())
    deadline.started(100L)
    deadline.moved(115L)
    assertEquals(165L, deadline.dueAt())
    deadline.started(165L)
    assertEquals(285L, deadline.dueAt())
  }

  @Test
  fun `continuous updates preserve the original rate limit without starving the preview`() {
    deadline.started(100L)
    deadline.moved(125L)
    deadline.moved(160L)
    deadline.moved(190L)
    assertEquals(220L, deadline.dueAt())
    deadline.reset()
    assertEquals(0L, deadline.dueAt())
  }

  @Test
  fun `regular frame updates shorten the wait after the last movement`() {
    deadline.moved(100L)
    deadline.started(100L)
    deadline.moved(116L)
    deadline.moved(132L)
    deadline.moved(148L)
    assertEquals(172L, deadline.dueAt())
    deadline.reset()
    deadline.moved(150L)
    deadline.started(150L)
    deadline.moved(166L)
    assertEquals(216L, deadline.dueAt())
  }

  @Test
  fun `a late frame keeps the next fast update from triggering an early seek`() {
    deadline.moved(100L)
    deadline.started(100L)
    deadline.moved(135L)
    deadline.moved(151L)
    assertEquals(194L, deadline.dueAt())
  }

  @Test
  fun `crop updates retain their own interval`() {
    val crop = SeekDeadline(32L)
    crop.started(100L)
    assertEquals(132L, crop.dueAt())
  }
}
