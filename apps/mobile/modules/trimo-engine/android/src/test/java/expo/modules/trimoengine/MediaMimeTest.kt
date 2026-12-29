package expo.modules.trimoengine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class MediaMimeTest {
  @Test fun declaredTypesAvoidExtraReads() {
    assertEquals("video/mp4", mediaMime("video/mp4", { error("read") }, { error("read") }))
  }

  @Test fun missingProviderTypeUsesVideoMetadata() {
    assertEquals("video/webm", mediaMime(null, { null }, { "video/webm" }))
  }

  @Test fun genericTypesCheckImageBoundsFirst() {
    for (type in listOf("*/*", "image/*", "application/octet-stream")) {
      assertEquals("image/png", mediaMime(type, { "image/png" }, { error("read") }))
    }
  }

  @Test fun audioAloneDoesNotBecomeVideo() {
    assertNull(mediaMime(null, { null }, { "audio/mp4" }))
  }
}
