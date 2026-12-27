package expo.modules.trimoengine

import org.junit.Assert.assertEquals
import org.junit.Test

class ProxyWindowTest {
  private val window = ProxyWindow()

  @Test
  fun `a simple opening yields to the first frame except when downscaling a large source`() {
    window.timeline(100, layered = false, opening = true)
    assertEquals(800L, window.remaining(200))
    assertEquals(0L, window.remaining(200, downscaling = true))
    window.scrub(250)
    assertEquals(1100L, window.remaining(350, downscaling = true))
  }

  @Test
  fun `a layered preview keeps priority even with large sources`() {
    window.timeline(100, layered = true, opening = true)
    assertEquals(800L, window.remaining(200, downscaling = true))
    window.rendered(150)
    assertEquals(0L, window.remaining(300, downscaling = true))
  }

  @Test
  fun `the first frame lets pending proxies start immediately`() {
    assertEquals(0L, window.remaining(10))
    window.timeline(10, layered = true, opening = true)
    assertEquals(800L, window.remaining(110))
    window.rendered(110)
    assertEquals(0L, window.remaining(110))
  }

  @Test
  fun `an opening without a rendered frame cannot block the queue indefinitely`() {
    window.timeline(20, layered = true, opening = true)
    assertEquals(1L, window.remaining(919))
    assertEquals(0L, window.remaining(920))
    assertEquals(0L, window.remaining(1_000))
  }

  @Test
  fun `a frame during a gesture does not restart the encoder`() {
    window.timeline(10, layered = true, opening = true)
    window.scrub(100)
    window.rendered(150)
    window.scrub(800)
    assertEquals(700L, window.remaining(1_300))
    assertEquals(0L, window.remaining(2_000))
  }

  @Test
  fun `closing the editor releases both delays`() {
    window.timeline(100, layered = true, opening = true)
    window.scrub(200)
    window.reset()
    assertEquals(0L, window.remaining(201))
  }

  @Test
  fun `a layered scrub gives the decoder a bounded pause with time to resume`() {
    window.timeline(100, layered = true, opening = true)
    window.scrub(200)
    assertEquals(true, window.yieldDecode(201))
    window.scrub(510)
    assertEquals(false, window.yieldDecode(520))
    window.scrub(580)
    assertEquals(false, window.yieldDecode(590))
    window.scrub(600)
    assertEquals(true, window.yieldDecode(601))
    window.reset()
    assertEquals(false, window.yieldDecode(602))
  }

  @Test
  fun `simple projects keep decoding during scrubs`() {
    window.timeline(100, layered = false, opening = true)
    window.scrub(200)
    assertEquals(false, window.yieldDecode(201))
  }

  @Test
  fun `adding and removing a layer updates priority without delaying opening again`() {
    window.timeline(100, layered = false, opening = true)
    window.rendered(150)
    window.timeline(200, layered = true, opening = false)
    assertEquals(0L, window.remaining(200))
    window.scrub(210)
    assertEquals(true, window.yieldDecode(211))
    window.timeline(220, layered = false, opening = false)
    assertEquals(false, window.yieldDecode(221))
  }

  @Test
  fun `rendering resumes the decoder and lifting the finger does not pause it again`() {
    window.timeline(100, layered = true, opening = true)
    window.scrub(200)
    window.rendered(230)
    assertEquals(false, window.yieldDecode(231))
    window.scrub(250)
    assertEquals(false, window.yieldDecode(251))
    window.scrub(350, active = false)
    assertEquals(false, window.yieldDecode(351))
  }
}
