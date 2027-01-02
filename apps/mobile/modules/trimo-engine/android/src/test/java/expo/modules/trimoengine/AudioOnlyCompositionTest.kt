package expo.modules.trimoengine

import androidx.annotation.OptIn
import androidx.media3.common.util.UnstableApi
import org.json.JSONException
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(UnstableApi::class)
class AudioOnlyCompositionTest {
  private val source = JSONObject(
    """
      {
        "schemaVersion": ${EngineTimeline.SCHEMA_VERSION},
        "durationUs": 1000000,
        "canvas": {"width": 640, "height": 360, "fps": 30},
        "background": {"kind": "blur", "amount": 0.4},
        "segments": [], "texts": [], "overlays": [], "filters": [],
        "audio": [{
          "id": "voice", "uri": "file:///voice.wav", "startUs": 0, "inUs": 0, "outUs": 1000000,
          "sourceDurationUs": 1000000, "volume": 1, "fadeInUs": 0, "fadeOutUs": 0,
          "speed": 1, "noiseReduction": 0, "enhanceVoice": false
        }]
      }
    """,
  )

  @Test
  fun `an audio clip without video needs no main lane`() {
    val timeline = EngineTimeline.parse(source.toString())
    assertEquals(1_000_000L, timeline.audio.single().durationUs)
    assertEquals(0, AudioOnlyComposition.mainLaneCount(timeline))
    assertNull(AudioOnlyComposition.build(timeline.copy(audio = emptyList()), emptySet()))
  }

  @Test
  fun `a project is silent only when it has no audio track`() {
    val timeline = EngineTimeline.parse(source.toString())
    assertFalse(AudioOnlyComposition.isSilent(timeline, emptySet()))
    assertTrue(AudioOnlyComposition.isSilent(timeline.copy(audio = emptyList()), emptySet()))
  }

  @Test
  fun `the mix keeps stereo input unchanged`() {
    val stereo = MixChains.matrices.single { it.inputChannelCount == 2 }
    assertTrue(stereo.isIdentity)
  }

  @Test
  fun `the engine requires the audio speed even when it is normal`() {
    source.getJSONArray("audio").getJSONObject(0).remove("speed")
    assertThrows(JSONException::class.java) { EngineTimeline.parse(source.toString()) }
  }

  @Test
  fun `the engine rejects an unknown background`() {
    source.getJSONObject("background").put("kind", "unknown")
    assertThrows(IllegalStateException::class.java) { EngineTimeline.parse(source.toString()) }
  }
}
