package expo.modules.trimoengine

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class TransitionProgressTest {
  private val progress = TransitionProgress()

  @Test
  fun `moving playback and short pauses never trigger a retry`() {
    assertFalse(progress.stalled(1200, 0))
    assertFalse(progress.stalled(1200, 199))
    assertFalse(progress.stalled(1300, 700))
    assertFalse(progress.stalled(2000, 1400))
  }

  @Test
  fun `a single millisecond retry cannot trigger a seek loop`() {
    assertFalse(progress.stalled(2000, 100))
    assertTrue(progress.stalled(2000, 300))
    assertFalse(progress.stalled(2000, 1500))
    assertFalse(progress.stalled(2001, 1600))
    assertFalse(progress.stalled(2001, 3000))
    assertFalse(progress.stalled(2100, 3100))
    assertTrue(progress.stalled(2100, 3700))
  }

  @Test
  fun `a new player starts with a fresh observation window`() {
    assertFalse(progress.stalled(2000, 0))
    progress.reset()
    assertFalse(progress.stalled(2000, 10000))
  }
}
