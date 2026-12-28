package expo.modules.trimoengine

import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class ProxyMetadataTest {
  @get:Rule val folder = TemporaryFolder()

  @Test
  fun `a new session reuses only previously probed matching durations`() {
    val file = folder.newFile("clip.mp4").apply { writeText("video") }
    val cache = ProxyMetadata(folder.root)
    assertNull(cache.cached("clip", 1_000_000))
    cache.remember(file, 1_000_000)
    assertEquals(file, ProxyMetadata(folder.root).cached("clip", 1_050_000))
    assertNull(cache.cached("clip", 1_050_001))
    assertNull(cache.cached("clip", 949_999))
    assertNull(cache.cached("clip", 1_000_000, "another source"))
    File(folder.root, "clip.probe").writeText("broken")
    assertNull(cache.cached("clip", 1_000_000))
  }

  @Test
  fun `changed and deleted files lose the fast path`() {
    val file = folder.newFile("clip.mp4").apply { writeText("video") }
    val cache = ProxyMetadata(folder.root)
    cache.remember(file, 1_000_000)
    file.setLastModified(file.lastModified() - 10_000)
    assertNull(cache.cached("clip", 1_000_000))
    cache.remember(file, 1_000_000)
    file.appendText("changed")
    assertNull(cache.cached("clip", 1_000_000))
    cache.remember(file, 1_000_000)
    file.delete()
    assertNull(cache.cached("clip", 1_000_000))
  }

  @Test
  fun `only proxy files inside the cache can be remembered`() {
    val dir = folder.newFolder("proxies")
    val file = folder.newFile("clip.mp4").apply { writeText("video") }
    val cache = ProxyMetadata(dir)
    cache.remember(file, 1_000_000)
    assertEquals(0, dir.listFiles()!!.size)
    assertNull(cache.cached("../clip", 1_000_000))
  }
}
