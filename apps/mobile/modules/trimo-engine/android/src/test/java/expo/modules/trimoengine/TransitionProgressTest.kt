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
    assertFalse(progress.stalled(2000, 300))
    assertFalse(progress.stalled(2000, 399))
    assertTrue(progress.stalled(2000, 400))
    assertTrue(progress.takeRetry(true))
    assertFalse(progress.stalled(2000, 1500))
    assertFalse(progress.stalled(2001, 1600))
    assertFalse(progress.stalled(2001, 3000))
    assertTrue(progress.isStalled)
    assertFalse(progress.stalled(2100, 3100))
    assertFalse(progress.isStalled)
    assertTrue(progress.stalled(2100, 3700))
  }

  @Test
  fun `a seek in flight defers the single retry until the player is ready`() {
    progress.stalled(2000, 0)
    assertTrue(progress.stalled(2000, 300))
    assertFalse(progress.takeRetry(false))
    assertFalse(progress.stalled(2000, 500))
    assertTrue(progress.takeRetry(true))
    assertFalse(progress.takeRetry(true))
    assertFalse(progress.stalled(2001, 600))
    assertFalse(progress.takeRetry(true))
  }

  @Test
  fun `natural progress cancels a deferred retry even for one millisecond`() {
    progress.stalled(2000, 0)
    assertTrue(progress.stalled(2000, 300))
    assertFalse(progress.takeRetry(false))
    assertFalse(progress.stalled(2001, 400))
    assertFalse(progress.isStalled)
    assertFalse(progress.takeRetry(true))
  }

  @Test
  fun `advancing playback keeps the short recovery threshold until reset`() {
    assertFalse(progress.stalled(1200, 0))
    assertFalse(progress.stalled(1300, 100))
    assertFalse(progress.stalled(1300, 299))
    assertTrue(progress.stalled(1300, 300))
    progress.reset()
    assertFalse(progress.stalled(1300, 400))
    assertFalse(progress.stalled(1300, 600))
    assertTrue(progress.stalled(1300, 700))
  }

  @Test
  fun `a new player starts with a fresh observation window`() {
    assertFalse(progress.stalled(2000, 0))
    progress.reset()
    assertFalse(progress.stalled(2000, 10000))
  }
}
