package expo.modules.trimoengine

import java.io.File
import java.io.IOException
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertThrows
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class ThumbnailGeneratorTest {
  @get:Rule val folder = TemporaryFolder()

  @Test
  fun `failed compression preserves the previous image and discards partial bytes`() {
    val file = folder.newFile("frame.jpg")
    file.writeText("previous")
    assertThrows(IOException::class.java) {
      writeThumbnail(file) {
        it.write(1)
        false
      }
    }
    assertEquals("previous", file.readText())
    assertFalse(File(folder.root, "frame.jpg.tmp").exists())
  }

  @Test
  fun `a failed rename rejects the thumbnail and removes the temporary file`() {
    val directory = folder.newFolder("frame.jpg")
    assertThrows(IOException::class.java) { writeThumbnail(directory) { true } }
    assertFalse(File(folder.root, "frame.jpg.tmp").exists())
  }
}
