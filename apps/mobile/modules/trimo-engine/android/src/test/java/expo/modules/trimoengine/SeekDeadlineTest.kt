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
  fun `crop updates retain their own interval`() {
    val crop = SeekDeadline(32L)
    crop.started(100L)
    assertEquals(132L, crop.dueAt())
  }
}
