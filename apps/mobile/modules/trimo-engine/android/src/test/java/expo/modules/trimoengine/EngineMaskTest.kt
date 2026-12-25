package expo.modules.trimoengine

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class EngineMaskTest {
  private fun json(shape: String) = JSONObject(
    """{"shape":"$shape","invert":true,"toMaskX":[1,2,3],"toMaskY":[4,5,6],"inner":0.1,"outer":0.2,"extentX":0.4,"extentY":0.7}""",
  )

  @Test
  fun `a mask keeps its rows, ramp and extents`() {
    assertEquals(
      EngineMask(MaskShape.LINEAR, true, MaskRow(1f, 2f, 3f), MaskRow(4f, 5f, 6f), 0.1f, 0.2f, 0.4f, 0.7f),
      EngineMask.parse(json("linear")),
    )
  }

  @Test
  fun `no mask and an unknown shape draw the whole picture`() {
    assertNull(EngineMask.parse(null))
    assertNull(EngineMask.parse(json("blob")))
  }
}
