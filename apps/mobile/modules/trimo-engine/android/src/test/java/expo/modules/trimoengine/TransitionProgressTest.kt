package expo.modules.trimoengine

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class TransitionProgressTest {
  private val progress = TransitionProgress()

  @Test
  fun `frozen video with a moving clock retries once until frames resume`() {
    assertFalse(progress.videoStalled(5000000, 5000))
    assertFalse(progress.videoStalled(5000000, 5300))
    assertTrue(progress.videoStalled(5000000, 5400))
    assertFalse(progress.videoStalled(5000000, 5900))
    assertFalse(progress.videoStalled(6000000, 6000))
    assertTrue(progress.videoStalled(6000000, 6400))
  }

  @Test
  fun `new frames and replay restart the observation window`() {
    assertFalse(progress.videoStalled(5000000, 5000))
    assertFalse(progress.videoStalled(5600000, 5600))
    assertFalse(progress.videoStalled(5600000, 0))
    progress.reset()
    assertFalse(progress.videoStalled(5600000, 9000))
  }

  @Test
  fun `moving playback and short pauses never trigger a retry`() {
    assertFalse(progress.stalled(1200, 0))
    assertFalse(progress.stalled(1200, 199))
    assertFalse(progress.stalled(1300, 700))
    assertFalse(progress.stalled(2000, 1400))
  }

  @Test
  fun `a recovery seek cannot trigger a seek loop`() {
    assertFalse(progress.stalled(2000, 100))
    assertFalse(progress.stalled(2000, 300))
    assertFalse(progress.stalled(2000, 399))
    assertTrue(progress.stalled(2000, 400))
    assertTrue(progress.takeRetry(true))
    assertFalse(progress.stalled(2000, 1500))
    assertFalse(progress.stalled(2050, 1600))
    assertFalse(progress.stalled(2050, 3000))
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
