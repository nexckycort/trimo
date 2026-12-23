package expo.modules.trimoengine

import android.net.Uri
import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.audio.AudioProcessor
import androidx.media3.common.audio.GainProcessor
import androidx.media3.common.util.UnstableApi
import androidx.media3.transformer.EditedMediaItem
import androidx.media3.transformer.EditedMediaItemSequence
import androidx.media3.transformer.Effects
import kotlin.math.pow

@OptIn(UnstableApi::class)
object AudioMix {
  fun processorsFor(segment: EngineSegment, crossfade: Pair<Long, Long> = 0L to 0L): List<AudioProcessor> =
    if (segment.isImage) emptyList()
    else cleanup(segment.noiseReduction, segment.enhanceVoice) + gain(
      segment.volume,
      maxOf(segment.fadeInUs, crossfade.first),
      maxOf(segment.fadeOutUs, crossfade.second),
      segment.durationUs,
    )

  fun sequences(timeline: EngineTimeline): List<EditedMediaItemSequence> =
    lanes(timeline.audio).map { lane ->
      val builder = EditedMediaItemSequence.Builder(setOf(C.TRACK_TYPE_AUDIO))
      lane.fold(0L) { endUs, clip ->
        if (clip.startUs > endUs) builder.addGap(clip.startUs - endUs)
        builder.addItem(buildAudio(clip, timeline.canvas.fps))
        clip.startUs + clip.durationUs
      }
      builder.build()
    }

  private fun lanes(clips: List<EngineAudio>): List<List<EngineAudio>> =
    clips.sortedBy { it.startUs }.fold(emptyList<List<EngineAudio>>()) { lanes, clip ->
      val free = lanes.indexOfFirst { lane -> lane.last().let { it.startUs + it.durationUs } <= clip.startUs }
      if (free == -1) lanes + listOf(listOf(clip))
      else lanes.mapIndexed { index, lane -> if (index == free) lane + clip else lane }
    }

  private fun buildAudio(clip: EngineAudio, fps: Int): EditedMediaItem {
    val clipping = MediaItem.ClippingConfiguration.Builder()
      .setStartPositionUs(clip.inUs)
      .setEndPositionUs(clip.outUs)
      .build()
    val mediaItem = MediaItem.Builder()
      .setUri(Uri.parse(clip.uri))
      .setClippingConfiguration(clipping)
      .build()
    val item = EditedMediaItem.Builder(mediaItem)
      .setDurationUs(maxOf(clip.sourceDurationUs, clip.outUs))
      .setRemoveVideo(true)
      .setEffects(Effects(
        cleanup(clip.noiseReduction, clip.enhanceVoice) +
          gain(clip.volume, clip.fadeInUs, clip.fadeOutUs, clip.durationUs, clip.duck, clip.startUs),
        emptyList(),
      ))
      .build()
    return ClipSpeed.apply(item, clip.speed, fps)
  }

  private fun cleanup(noiseReduction: Float, enhanceVoice: Boolean): List<AudioProcessor> =
    if (noiseReduction <= 0f && !enhanceVoice) emptyList()
    else listOf(CleanupProcessor(noiseReduction, enhanceVoice))

  fun gain(
    volume: Float,
    fadeInUs: Long = 0,
    fadeOutUs: Long = 0,
    durationUs: Long = 0,
    duck: EngineDuck? = null,
    startUs: Long = 0,
  ): List<AudioProcessor> {
    val level = volume.coerceIn(0f, 1f)
    if (level >= 1f && fadeInUs <= 0 && fadeOutUs <= 0 && duck == null) return emptyList()
    return listOf(
      GainProcessor(FadeGain(level, fadeInUs.coerceAtLeast(0), fadeOutUs.coerceAtLeast(0), durationUs, duck, startUs)),
    )
  }
}

@OptIn(UnstableApi::class)
private class FadeGain(
  private val volume: Float,
  private val fadeInUs: Long,
  private val fadeOutUs: Long,
  durationUs: Long,
  duck: EngineDuck?,
  startUs: Long,
) : GainProcessor.GainProvider {
  private val fadeOutStartUs = if (fadeOutUs > 0) durationUs - fadeOutUs else Long.MAX_VALUE
  private val ducking = duck?.let { DuckGain(it, startUs) }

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
