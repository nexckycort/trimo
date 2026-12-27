package expo.modules.trimoengine

import org.junit.Assert.assertEquals
import org.junit.Test

class ProxyWindowTest {
  private val window = ProxyWindow()

  @Test
  fun `a simple opening yields to the first frame except when downscaling a large source`() {
    window.opening(100, layered = false)
    assertEquals(800L, window.remaining(200))
    assertEquals(0L, window.remaining(200, downscaling = true))
    window.scrub(250)
    assertEquals(1100L, window.remaining(350, downscaling = true))
  }

  @Test
  fun `a layered preview keeps priority even with large sources`() {
    window.opening(100, layered = true)
    assertEquals(800L, window.remaining(200, downscaling = true))
    window.rendered()
    assertEquals(0L, window.remaining(300, downscaling = true))
  }

  @Test
  fun `the first frame lets pending proxies start immediately`() {
    assertEquals(0L, window.remaining(10))
    window.opening(10)
    assertEquals(800L, window.remaining(110))
    window.rendered()
    assertEquals(0L, window.remaining(110))
  }

  @Test
  fun `an opening without a rendered frame cannot block the queue indefinitely`() {
    window.opening(20)
    assertEquals(1L, window.remaining(919))
    assertEquals(0L, window.remaining(920))
    assertEquals(0L, window.remaining(1_000))
  }

  @Test
  fun `a frame during a gesture does not restart the encoder`() {
    window.opening(10)
    window.scrub(100)
    window.rendered()
    window.scrub(800)
    assertEquals(700L, window.remaining(1_300))
    assertEquals(0L, window.remaining(2_000))
  }

  @Test
  fun `closing the editor releases both delays`() {
    window.opening(100)
    window.scrub(200)
    window.reset()
    assertEquals(0L, window.remaining(201))
  }
}
