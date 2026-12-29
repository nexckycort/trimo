package expo.modules.trimoengine

import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.audio.AudioProcessingPipeline
import androidx.media3.common.audio.AudioProcessor
import androidx.media3.common.audio.AudioProcessor.AudioFormat
import androidx.media3.common.audio.AudioProcessor.StreamMetadata
import androidx.media3.common.util.UnstableApi
import com.google.common.collect.ImmutableList
import java.nio.ByteBuffer
import java.nio.ByteOrder
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(UnstableApi::class)
class LiveVolumeTest {
  private val look = EngineLook(EngineAdjust(0f, 0f, 0f, 0f, 0f, 0f), null, null, null)
  private val clip = EngineSegment(
    clipId = "clip",
    uri = "file:///clip.mp4",
    isImage = false,
    startUs = 0,
    inUs = 0,
    outUs = 1_000_000,
    sourceDurationUs = 4_000_000,
    volume = 1f,
    filter = null,
    fadeInUs = 0,
    fadeOutUs = 0,
    speed = 1f,
    look = look,
  )
  private val music = EngineAudio("music", "file:///music.m4a", 0, 0, 1_000_000, 4_000_000, 1f, 0, 0)
  private val overlay = EngineOverlay(
    id = "overlay",
    uri = "file:///overlay.mp4",
    isImage = false,
    startUs = 0,
    inUs = 0,
    outUs = 1_000_000,
    sourceDurationUs = 4_000_000,
    width = 16,
    height = 9,
    transform = EngineTransform(0.5f, 0.5f, 0.5f, 0f, 1f),
    keyframes = Keyframes(LongArray(0), FloatArray(0), emptyArray(), 5),
    volume = 1f,
    look = look,
  )
  private val plain = EngineTimeline(
    durationUs = 1_000_000,
    canvas = EngineCanvas(1280, 720, 30),
    segments = listOf(clip),
    texts = emptyList(),
    audio = listOf(music),
    overlays = emptyList(),
  )
  private val layered = plain.copy(overlays = listOf(overlay))

  private fun duck(endUs: Long) = EngineDuck(12.0, 50_000, 200_000, listOf(300_000), listOf(endUs))

  private fun EngineTimeline.clip(change: EngineSegment.() -> EngineSegment) = copy(segments = segments.map(change))
  private fun EngineTimeline.music(change: EngineAudio.() -> EngineAudio) = copy(audio = audio.map(change))
  private fun EngineTimeline.overlay(change: EngineOverlay.() -> EngineOverlay) = copy(overlays = overlays.map(change))

  private val levelEdits = listOf<EngineTimeline.() -> EngineTimeline>(
    { clip { copy(volume = 0f) } },
    { clip { copy(volume = 0.4f, fadeInUs = 200_000, fadeOutUs = 300_000) } },
    { music { copy(volume = 0.3f) } },
    { music { copy(fadeInUs = 100_000, fadeOutUs = 100_000) } },
    { music { copy(duck = duck(600_000)) } },
    { overlay { copy(volume = 0.2f) } },
  )

  private class Playing(processors: List<AudioProcessor>, positionUs: Long = 0) {
    private val pipeline = AudioProcessingPipeline(ImmutableList.copyOf(processors))
    val isOperational get() = pipeline.isOperational

    init {
      pipeline.configure(AudioFormat(RATE, 2, C.ENCODING_PCM_16BIT))
      pipeline.flush(StreamMetadata.Builder().setPositionOffsetUs(positionUs).build())
    }

    fun play(frames: Int): ShortArray {
      val input = ByteBuffer.allocateDirect(frames * 4).order(ByteOrder.nativeOrder())
      repeat(frames * 2) { input.putShort(LOUD) }
      input.flip()
      if (!pipeline.isOperational) return ShortArray(frames * 2) { LOUD }
      val heard = ShortArray(frames * 2)
      var count = 0
      while (count < heard.size) {
        pipeline.queueInput(input)
        val output = pipeline.output
        while (output.hasRemaining()) heard[count++] = output.getShort()
      }
      return heard
    }
  }

  private fun assertSameSound(expected: ShortArray, actual: ShortArray) = assertArrayEquals(expected, actual)

  @Test
  fun `every volume, fade and duck edit keeps the player`() {
    listOf(plain, layered).forEach { built ->
      levelEdits.forEachIndexed { index, edit ->
        assertTrue("edit $index", LiveTimeline(built, 30).updateIfCompatible(built.edit()) != null)
      }
    }
  }

  @Test
  fun `edits that change what is decoded or cleaned still rebuild`() {
    val live = LiveTimeline(layered, 30)
    listOf(
      layered.clip { copy(volume = 0.5f, outUs = 900_000) },
      layered.clip { copy(volume = 0.5f, speed = 2f) },
      layered.clip { copy(volume = 0.5f, noiseReduction = 0.5f) },
      layered.clip { copy(volume = 0.5f, enhanceVoice = true) },
      layered.music { copy(volume = 0.5f, startUs = 100_000) },
      layered.music { copy(volume = 0.5f, uri = "file:///other.m4a") },
      layered.overlay { copy(volume = 0.5f, startUs = 100_000) },
      layered.copy(audio = emptyList()),
      layered.copy(segments = listOf(clip, clip.copy(clipId = "second", startUs = 1_000_000))),
    ).forEachIndexed { index, next -> assertFalse("edit $index", live.updateIfCompatible(next) != null) }
  }

  @Test
  fun `only an edit that is heard asks a paused preview to seek`() {
    val live = LiveTimeline(plain, 30)
    val moved = plain.copy(background = EngineBackground.BLACK.copy(color = 7))
    assertTrue(checkNotNull(live.updateIfCompatible(moved)))
    assertFalse(checkNotNull(live.updateIfCompatible(moved.clip { copy(volume = 0.5f) })))
    assertTrue(checkNotNull(live.updateIfCompatible(moved.clip { copy(volume = 0.5f) })))
    assertFalse(checkNotNull(live.updateIfCompatible(moved.clip { copy(volume = 0.5f) }.music { copy(duck = duck(600_000)) })))
    assertTrue(checkNotNull(live.updateIfCompatible(moved.clip { copy(volume = 0.5f) }.music { copy(duck = duck(600_000)) })))
    assertFalse(checkNotNull(live.updateIfCompatible(moved)))
  }

  @Test
  fun `an edit is heard from the next sample, the same as in a rebuilt player`() {
    val live = LiveTimeline(layered, 30)
    val clipSound = Playing(AudioMix.processorsFor(clip, CROSSFADE) { live.timeline.segments[0] })
    val musicSound = Playing(AudioMix.processorsFor(music) { live.timeline.audio[0] })
    val overlaySound = Playing(AudioMix.processorsFor(overlay) { live.timeline.overlays[0] })
    levelEdits.plus({ this }).fold(0) { played, edit ->
      val next = layered.edit()
      assertTrue(live.updateIfCompatible(next) != null)
      val positionUs = played * C.MICROS_PER_SECOND / RATE
      assertSameSound(
        Playing(AudioMix.processorsFor(next.segments[0], CROSSFADE), positionUs).play(CHUNK),
        clipSound.play(CHUNK),
      )
      assertSameSound(Playing(AudioMix.processorsFor(next.audio[0]), positionUs).play(CHUNK), musicSound.play(CHUNK))
      assertSameSound(Playing(AudioMix.processorsFor(next.overlays[0]), positionUs).play(CHUNK), overlaySound.play(CHUNK))
      played + CHUNK
    }
  }

  @Test
  fun `a clip at full volume can be turned down while it plays`() {
    val live = LiveTimeline(plain, 30)
    val sound = Playing(AudioMix.processorsFor(clip) { live.timeline.segments[0] })
    assertArrayEquals(ShortArray(200) { LOUD }, sound.play(100))
    live.updateIfCompatible(plain.clip { copy(volume = 0.5f) })
    assertArrayEquals(ShortArray(200) { (LOUD * 0.5f).toInt().toShort() }, sound.play(100))
    live.updateIfCompatible(plain.clip { copy(volume = 0f) })
    assertArrayEquals(ShortArray(200), sound.play(100))
    live.updateIfCompatible(plain)
    assertArrayEquals(ShortArray(200) { LOUD }, sound.play(100))
  }

  @Test
  fun `a fade follows the length the clip has after its speed`() {
    val fast = clip.copy(speed = 2f, fadeOutUs = 100_000)
    val live = LiveTimeline(plain.copy(segments = listOf(fast.copy(fadeOutUs = 0))), 30)
    val sound = Playing(AudioMix.processorsFor(live.timeline.segments[0]) { live.timeline.segments[0] })
    live.updateIfCompatible(plain.copy(segments = listOf(fast)))
    val heard = sound.play(RATE / 2)
    assertEquals(LOUD, heard[RATE * 2 / 5 - 2])
    assertNotEquals(LOUD, heard[RATE - 2])
    assertSameSound(Playing(AudioMix.processorsFor(fast)).play(RATE / 2), heard)
  }

  @Test
  fun `an export leaves out the gain it does not need`() {
    assertTrue(AudioMix.processorsFor(clip).isEmpty())
    assertTrue(AudioMix.processorsFor(music).isEmpty())
    assertTrue(AudioMix.processorsFor(overlay).isEmpty())
    assertFalse(Playing(AudioMix.processorsFor(clip)).isOperational)
  }

  private companion object {
    const val RATE = 48_000
    const val CHUNK = 6_000
    const val LOUD: Short = 20_000
    val CROSSFADE = 50_000L to 80_000L
  }
}
