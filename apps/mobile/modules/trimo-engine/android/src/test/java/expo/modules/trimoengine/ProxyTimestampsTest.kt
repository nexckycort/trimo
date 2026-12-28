package expo.modules.trimoengine

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ProxyTimestampsTest {
  @Test
  fun `accepts dropping frames from a variable cadence`() {
    assertTrue(matchesProxyTimestamps(listOf(0L, 17_000L, 53_000L, 100_000L), listOf(0L, 53_500L, 100_000L)))
  }

  @Test
  fun `rejects drift and duplicated frames even with matching endpoints`() {
    val original = listOf(0L, 17_000L, 53_000L, 100_000L)
    assertFalse(matchesProxyTimestamps(original, listOf(0L, 33_000L, 100_000L)))
    assertFalse(matchesProxyTimestamps(original, listOf(0L, 17_000L, 17_000L, 100_000L)))
  }
}
