package expo.modules.trimoengine

import androidx.media3.common.C
import org.junit.Assert.assertEquals
import org.junit.Test

class ScrubTargetTest {
  @Test
  fun `a rendered target needs no second seek at release even before ready`() {
    val target = ScrubTarget()
    target.positionMs = 1140L
    target.rendered(1140L, redrawPending = false)
    assertEquals(C.TIME_UNSET, target.take())
  }

  @Test
  fun `a pending redraw keeps the exact position across the redraw step`() {
    val target = ScrubTarget()
    target.positionMs = 1140L
    target.rendered(1140L, redrawPending = true)
    target.rendered(RedrawStep().targetMs(1140L, 5000L), redrawPending = false)
    assertEquals(1140L, target.take())
    assertEquals(C.TIME_UNSET, target.take())
  }

  @Test
  fun `a previous frame cannot consume a newer target`() {
    val target = ScrubTarget()
    target.positionMs = 2280L
    target.rendered(1140L, redrawPending = false)
    assertEquals(2280L, target.take())
  }
}
