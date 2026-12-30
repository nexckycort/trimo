package expo.modules.trimoengine

import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.audio.AudioProcessor
import androidx.media3.common.audio.GainProcessor
import androidx.media3.common.util.UnstableApi
import androidx.media3.transformer.EditedMediaItem
import androidx.media3.transformer.EditedMediaItemSequence
import androidx.media3.transformer.Effects
import kotlin.math.pow

@OptIn(UnstableApi::class)
object AudioMix {
  fun processorsFor(
    segment: EngineSegment,
    crossfade: Pair<Long, Long> = 0L to 0L,
    current: (() -> EngineSegment)? = null,
  ): List<AudioProcessor> =
    if (segment.isImage) emptyList()
    else cleanup(segment.noiseReduction, segment.enhanceVoice, segment.voiceProfile) + gain(segment, current) {
      GainLevel(it.volume, maxOf(it.fadeInUs, crossfade.first), maxOf(it.fadeOutUs, crossfade.second), it.durationUs)
    }

  fun processorsFor(overlay: EngineOverlay, current: (() -> EngineOverlay)? = null): List<AudioProcessor> =
    gain(overlay, current) { GainLevel(it.volume) }

  fun processorsFor(clip: EngineAudio, current: (() -> EngineAudio)? = null): List<AudioProcessor> =
    cleanup(clip.noiseReduction, clip.enhanceVoice, clip.voiceProfile) + gain(clip, current) {
      GainLevel(it.volume, it.fadeInUs, it.fadeOutUs, it.durationUs, it.duck, it.startUs)
    }

  fun sameLevels(a: EngineTimeline, b: EngineTimeline) =
    a.segments.indices.all { sameLevel(a.segments[it], b.segments[it]) } &&
      a.overlays.indices.all { a.overlays[it].volume == b.overlays[it].volume } &&
      a.audio.indices.all { sameLevel(a.audio[it], b.audio[it]) }

  private fun sameLevel(a: EngineSegment, b: EngineSegment) =
    a.volume == b.volume && a.fadeInUs == b.fadeInUs && a.fadeOutUs == b.fadeOutUs

  private fun sameLevel(a: EngineAudio, b: EngineAudio) =
    a.volume == b.volume && a.fadeInUs == b.fadeInUs && a.fadeOutUs == b.fadeOutUs && a.duck == b.duck

  fun sequences(timeline: EngineTimeline, live: LiveTimeline? = null): List<EditedMediaItemSequence> =
    lanes(timeline.audio).map { lane ->
      val builder = EditedMediaItemSequence.Builder(setOf(C.TRACK_TYPE_AUDIO))
      val laneEndUs = lane.fold(0L) { endUs, clip ->
        if (clip.startUs > endUs) builder.addGap(clip.startUs - endUs)
        builder.addItem(buildAudio(clip, timeline.canvas.fps, live?.let { current(it, timeline.audio.indexOf(clip)) }))
        clip.startUs + clip.durationUs
      }
      // Media3 stays silent, with its clock stopped, until every lane sends audio; a player built past this lane's end would wait forever.
      if (live != null && timeline.durationUs > laneEndUs) builder.addGap(timeline.durationUs - laneEndUs)
      builder.build()
    }

  private fun current(live: LiveTimeline, index: Int) = { live.timeline.audio[index] }

  private fun lanes(clips: List<EngineAudio>): List<List<EngineAudio>> =
    clips.sortedBy { it.startUs }.fold(emptyList<List<EngineAudio>>()) { lanes, clip ->
      val free = lanes.indexOfFirst { lane -> lane.last().let { it.startUs + it.durationUs } <= clip.startUs }
      if (free == -1) lanes + listOf(listOf(clip))
      else lanes.mapIndexed { index, lane -> if (index == free) lane + clip else lane }
    }

  private fun buildAudio(clip: EngineAudio, fps: Int, current: (() -> EngineAudio)?): EditedMediaItem {
    val effects = Effects(processorsFor(clip, current), emptyList())
    val item = CompositionFactory.clippedVideo(
      clip.uri, clip.inUs, clip.outUs, clip.sourceDurationUs, effects, removeVideo = true,
    )
    return ClipSpeed.apply(item, clip.speed, fps)
  }

  private fun cleanup(noiseReduction: Float, enhanceVoice: Boolean, profile: VoiceProfile?): List<AudioProcessor> =
    if (noiseReduction <= 0f && !enhanceVoice && profile == null) emptyList()
    else listOf(CleanupProcessor(noiseReduction, enhanceVoice, profile))

  private fun <T : Any> gain(built: T, current: (() -> T)?, levelOf: (T) -> GainLevel): List<AudioProcessor> {
    if (current != null) return listOf(GainProcessor(LiveGain(current, Cached { FadeGain(levelOf(it)) })))
    val level = levelOf(built)
    return if (level.isUnity) emptyList() else listOf(GainProcessor(FadeGain(level)))
  }
}

private class GainLevel(
  volume: Float,
  fadeInUs: Long = 0,
  fadeOutUs: Long = 0,
  val durationUs: Long = 0,
  val duck: EngineDuck? = null,
  val startUs: Long = 0,
) {
  val volume = volume.coerceIn(0f, 1f)
  val fadeInUs = fadeInUs.coerceAtLeast(0)
  val fadeOutUs = fadeOutUs.coerceAtLeast(0)
  val isUnity get() = volume >= 1f && fadeInUs == 0L && fadeOutUs == 0L && duck == null
}

@OptIn(UnstableApi::class)
private class LiveGain<T : Any>(private val current: () -> T, private val gains: Cached<T, FadeGain>) :
  GainProcessor.GainProvider {
  private var gain = gains.of(current())

  override fun getGainFactorAtSamplePosition(samplePosition: Long, sampleRate: Int): Float {
    gain = gains.of(current())
    return gain.getGainFactorAtSamplePosition(samplePosition, sampleRate)
  }

  // Media3 leaves out a processor that is unity to the end, and then a later edit could not reach it.
  override fun isUnityUntil(samplePosition: Long, sampleRate: Int): Long {
    val until = gain.isUnityUntil(samplePosition, sampleRate)
    return if (until == C.TIME_END_OF_SOURCE) samplePosition + sampleRate else until
  }
}

@OptIn(UnstableApi::class)
private class FadeGain(level: GainLevel) : GainProcessor.GainProvider {
  private val volume = level.volume
  private val fadeInUs = level.fadeInUs
  private val fadeOutUs = level.fadeOutUs
  private val fadeOutStartUs = if (fadeOutUs > 0) level.durationUs - fadeOutUs else Long.MAX_VALUE
  private val ducking = level.duck?.let { DuckGain(it, level.startUs) }

  override fun getGainFactorAtSamplePosition(samplePosition: Long, sampleRate: Int): Float {
    val us = samplePosition * C.MICROS_PER_SECOND / sampleRate
    val ramp = when {
      us < fadeInUs -> us.toFloat() / fadeInUs
      us >= fadeOutStartUs -> (fadeOutUs - (us - fadeOutStartUs)).toFloat() / fadeOutUs
      else -> 1f
    }
    return volume * ramp.coerceIn(0f, 1f) * (ducking?.gainAt(samplePosition, sampleRate) ?: 1f)
  }

  override fun isUnityUntil(samplePosition: Long, sampleRate: Int): Long {
    if (getGainFactorAtSamplePosition(samplePosition, sampleRate) != 1f) return C.TIME_UNSET
    val us = samplePosition * C.MICROS_PER_SECOND / sampleRate
    if (us < fadeInUs || us >= fadeOutStartUs) return samplePosition + 1
    val fadeUntil = if (fadeOutStartUs == Long.MAX_VALUE) Long.MAX_VALUE
    else maxOf(samplePosition + 1, fadeOutStartUs * sampleRate / C.MICROS_PER_SECOND)
    val duckUntil = ducking?.unityUntil(samplePosition, sampleRate) ?: Long.MAX_VALUE
    val until = minOf(fadeUntil, duckUntil)
    return if (until == Long.MAX_VALUE) C.TIME_END_OF_SOURCE else until
  }
}

private class DuckGain(private val duck: EngineDuck, private val startUs: Long) {
  private val floor = 10.0.pow(-duck.amountDb / 20)
  private var rate = 0
  private var starts = LongArray(0)
  private var ends = LongArray(0)
  private var attack = 1L
  private var release = 1L
  private var offset = 0L
  private var cursor = 0
  private var lastFrame = Long.MIN_VALUE

  fun gainAt(samplePosition: Long, sampleRate: Int): Float {
    prepare(sampleRate)
    val frame = offset + samplePosition
    val next = indexAfter(frame)
    var level = 0.0
    if (next > 0) {
      val since = frame - ends[next - 1]
      if (since < 0) level = 1.0
      else if (since < release) level = smooth(1.0 - since.toDouble() / release)
    }
    if (next < starts.size) {
      val until = starts[next] - frame
      if (until < attack) level = maxOf(level, smooth(1.0 - until.toDouble() / attack))
    }
    return (1.0 - (1.0 - floor) * level).toFloat()
  }

  fun unityUntil(samplePosition: Long, sampleRate: Int): Long {
    prepare(sampleRate)
    val next = indexAfter(offset + samplePosition)
    if (next >= starts.size) return Long.MAX_VALUE
    return maxOf(samplePosition + 1, starts[next] - attack - offset)
  }

  private fun prepare(sampleRate: Int) {
    if (rate == sampleRate) return
    rate = sampleRate
    fun frames(us: Long) = Math.round(us.toDouble() / C.MICROS_PER_SECOND * sampleRate)
    starts = LongArray(duck.starts.size) { frames(duck.starts[it]) }
    ends = LongArray(duck.ends.size) { frames(duck.ends[it]) }
    attack = maxOf(1L, frames(duck.attackUs))
    release = maxOf(1L, frames(duck.releaseUs))
    offset = frames(startUs)
    cursor = 0
    lastFrame = Long.MIN_VALUE
  }

  private fun indexAfter(frame: Long): Int {
    if (frame < lastFrame) {
      var low = 0
      var high = starts.size
      while (low < high) {
        val middle = (low + high) ushr 1
        if (starts[middle] <= frame) low = middle + 1 else high = middle
      }
      cursor = low
    } else {
      while (cursor < starts.size && starts[cursor] <= frame) cursor++
    }
    lastFrame = frame
    return cursor
  }

  private fun smooth(t: Double) = t * t * (3 - 2 * t)
}
