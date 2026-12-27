package expo.modules.trimoengine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class PendingBuildTest {
  private val background = ArrayDeque<Runnable>()
  private val main = ArrayDeque<Runnable>()
  private val built = mutableListOf<String>()
  private val received = mutableListOf<String>()
  private val builds = PendingBuild<String, String>(background::add, main::add) {
    built.add(it)
    if (it == "broken") error("cannot build") else "$it built"
  }

  private fun run(queue: ArrayDeque<Runnable>) {
    while (queue.isNotEmpty()) queue.removeFirst().run()
  }

  private fun settle() {
    run(background)
    run(main)
  }

  private fun receive(result: Result<String>) {
    received.add(result.getOrElse { "failed: ${it.message}" })
  }

  @Test
  fun `a finished build is handed over at once and never rebuilt`() {
    builds.start("a")
    settle()
    builds.take("a", ::receive)
    assertEquals(listOf("a built"), received)
    assertEquals(listOf("a"), built)
  }

  @Test
  fun `a build still running is delivered when it finishes`() {
    builds.start("a")
    builds.take("a", ::receive)
    assertTrue(received.isEmpty())
    settle()
    assertEquals(listOf("a built"), received)
    assertEquals(listOf("a"), built)
  }

  @Test
  fun `taking without a head start builds once`() {
    builds.take("a", ::receive)
    settle()
    assertEquals(listOf("a built"), received)
    assertEquals(listOf("a"), built)
  }

  @Test
  fun `a taken build is not handed out twice`() {
    builds.start("a")
    settle()
    builds.take("a", ::receive)
    builds.take("a", ::receive)
    settle()
    assertEquals(listOf("a built", "a built"), received)
    assertEquals(listOf("a", "a"), built)
  }

  @Test
  fun `a newer key replaces a build that was never taken`() {
    builds.start("a")
    run(background)
    builds.take("b", ::receive)
    settle()
    assertEquals(listOf("b built"), received)
  }

  @Test
  fun `a superseded receiver is never called`() {
    builds.take("a", ::receive)
    builds.start("b")
    settle()
    assertTrue(received.isEmpty())
    builds.take("b", ::receive)
    assertEquals(listOf("b built"), received)
    assertEquals(listOf("b"), built)
  }

  @Test
  fun `clearing drops a finished build and one in flight`() {
    builds.start("a")
    settle()
    builds.clear()
    builds.take("a", ::receive)
    run(background)
    builds.clear()
    run(main)
    assertTrue(received.isEmpty())
    assertEquals(listOf("a", "a"), built)
  }

  @Test
  fun `a failed build reports its error`() {
    builds.take("broken", ::receive)
    settle()
    assertEquals(listOf("failed: cannot build"), received)
  }
}
