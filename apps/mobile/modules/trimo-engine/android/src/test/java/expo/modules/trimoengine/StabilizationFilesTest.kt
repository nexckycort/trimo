package expo.modules.trimoengine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Test

class StabilizationFilesTest {
  private val reads = mutableListOf<String>()
  private val broken = mutableSetOf<String>()
  private val files = StabilizationFiles { uri ->
    reads += uri
    if (uri in broken) null else fileOf(uri)
  }

  @Test
  fun `every stabilized clip of a long timeline keeps its file`() {
    val uris = (0 until 40).map { "file:///proxies/a$it.stab3-60-android2.json" }.toSet()
    val held = files.hold(uris)
    assertEquals(uris, held.keys)
    assertEquals(uris, files.held(uris)?.keys)
    assertEquals(40, reads.size)
  }

  @Test
  fun `a held file is not read again`() {
    val uri = "file:///proxies/a.stab3-60-android2.json"
    val first = files.hold(setOf(uri))
    assertSame(first[uri], files.held(setOf(uri))?.get(uri))
    assertSame(first[uri], files.load(setOf(uri))[uri])
    assertEquals(listOf(uri), reads)
  }

  @Test
  fun `a file that could not be read is read again next time`() {
    val uri = "file:///proxies/a.stab3-60-android2.json"
    broken += uri
    assertNull(files.hold(setOf(uri))[uri])
    assertNull(files.held(setOf(uri)))
    broken.clear()
    assertEquals(setOf(uri), files.hold(setOf(uri)).keys)
  }

  @Test
  fun `files the timeline no longer uses are let go`() {
    val kept = "file:///proxies/a.stab3-60-android2.json"
    val dropped = "file:///proxies/b.stab3-60-android2.json"
    files.hold(setOf(kept, dropped))
    assertEquals(setOf(kept), files.held(setOf(kept))?.keys)
    assertNull(files.held(setOf(kept, dropped)))
  }

  @Test
  fun `an export reads what the preview does not hold without letting go of the preview's files`() {
    val preview = "file:///proxies/a.stab3-60-android2.json"
    val export = "file:///proxies/b.stab3-60-android2.json"
    files.hold(setOf(preview))
    assertEquals(setOf(preview, export), files.load(setOf(preview, export)).keys)
    assertEquals(setOf(preview), files.held(setOf(preview))?.keys)
  }

  private fun fileOf(uri: String) = requireNotNull(
    Stabilization.of(1.0, longArrayOf(0L), floatArrayOf(uri.length / 1000f), FloatArray(1), FloatArray(1), FloatArray(1) { 1f }),
  )
}
