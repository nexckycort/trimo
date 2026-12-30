package expo.modules.trimoengine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import java.io.File
import org.junit.Assert.assertTrue
import org.junit.Assert.assertFalse
import org.junit.Assert.assertThrows

class MediaMimeTest {
  @Test fun redmiJpegAliasWorksForSavedClipsAndNewImports() {
    for (type in listOf("image/jpg", " IMAGE/JPG; charset=binary", "image/jpeg")) {
      assertEquals("image/jpeg", canonicalImageMime(type))
      assertEquals("image/jpeg", mediaMime(type, { error("read") }, { error("read") }))
    }
    assertEquals("image/jpeg", mediaMime(null, { "image/jpg" }, { null }))
    assertEquals("image/png", canonicalImageMime("image/png"))
    assertNull(canonicalImageMime("video/hevc"))
    assertNull(canonicalImageMime("image/*"))
    assertNull(canonicalImageMime(null))
  }

  @Test fun declaredTypesAvoidExtraReads() {
    assertEquals("video/mp4", mediaMime("video/mp4", { error("read") }, { error("read") }))
  }

  @Test fun missingProviderTypeUsesVideoMetadata() {
    assertEquals("video/webm", mediaMime(null, { null }, { "video/webm" }))
  }

  @Test fun genericTypesCheckImageBoundsFirst() {
    for (type in listOf("*/*", "image/*", "application/octet-stream", "", "unknown", "video/")) {
      assertEquals("image/png", mediaMime(type, { "image/png" }, { error("read") }))
    }
  }

  @Test fun audioAloneDoesNotBecomeVideo() {
    assertNull(mediaMime(null, { null }, { "audio/mp4" }))
  }

  @Test fun normalizedTypeAvoidsProbing() {
    assertEquals("video/mp4", mediaMime(" Video/MP4; codecs=avc1", { error("read") }, { error("read") }))
  }

  @Test fun failedBatchDiscardsOnlyItsOwnCopies() {
    val original = File.createTempFile("source", ".mp4")
    val copy = File.createTempFile("local", ".mp4")
    try {
      assertThrows(IllegalStateException::class.java) {
        withMediaCopies<Unit> { copies ->
          copies.add(copy)
          error("second source unavailable")
        }
      }
      assertFalse(copy.exists())
      assertTrue(original.exists())
      withMediaCopies { copies -> copies.add(copy.apply { createNewFile() }) }
      assertTrue(copy.exists())
    } finally {
      original.delete()
      copy.delete()
    }
  }
}
