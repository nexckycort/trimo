package expo.modules.trimoengine

import expo.modules.trimoengine.ProxyAttempts.Action
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ProxyAttemptsTest {
  @Test fun oneFallbackEvenIfTheFastAttemptReportsTwice() {
    val attempts = ProxyAttempts()
    assertTrue(attempts.accepts(true))
    assertEquals(Action.RETRY, attempts.failed(true))
    assertFalse(attempts.accepts(true))
    assertEquals(Action.IGNORE, attempts.failed(true))
    assertTrue(attempts.accepts(false))
    assertEquals(Action.REJECT, attempts.failed(false))
  }

  @Test fun anUnrelatedJobStillStartsFast() {
    val first = ProxyAttempts()
    first.failed(true)
    val next = ProxyAttempts()
    assertFalse(next.accepts(false))
    assertTrue(next.accepts(true))
  }
}
