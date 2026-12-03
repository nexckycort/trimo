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

@OptIn(UnstableApi::class)
object AudioMix {
  fun processorsFor(segment: EngineSegment, crossfade: Pair<Long, Long> = 0L to 0L): List<AudioProcessor> =
    if (segment.isImage) emptyList()
    else gain(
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
        builder.addItem(buildAudio(clip))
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

  private fun buildAudio(clip: EngineAudio): EditedMediaItem {
    val clipping = MediaItem.ClippingConfiguration.Builder()
      .setStartPositionUs(clip.inUs)
      .setEndPositionUs(clip.outUs)
      .build()
    val mediaItem = MediaItem.Builder()
      .setUri(Uri.parse(clip.uri))
      .setClippingConfiguration(clipping)
      .build()
    return EditedMediaItem.Builder(mediaItem)
      .setDurationUs(maxOf(clip.sourceDurationUs, clip.outUs))
      .setRemoveVideo(true)
      .setEffects(Effects(gain(clip.volume, clip.fadeInUs, clip.fadeOutUs, clip.durationUs), emptyList()))
      .build()
  }

  fun gain(volume: Float, fadeInUs: Long = 0, fadeOutUs: Long = 0, durationUs: Long = 0): List<AudioProcessor> {
    val level = volume.coerceIn(0f, 1f)
    if (level >= 1f && fadeInUs <= 0 && fadeOutUs <= 0) return emptyList()
    return listOf(GainProcessor(FadeGain(level, fadeInUs.coerceAtLeast(0), fadeOutUs.coerceAtLeast(0), durationUs)))
  }
}

@OptIn(UnstableApi::class)
private class FadeGain(
  private val volume: Float,
  private val fadeInUs: Long,
  private val fadeOutUs: Long,
  durationUs: Long,
) : GainProcessor.GainProvider {
  private val fadeOutStartUs = if (fadeOutUs > 0) durationUs - fadeOutUs else Long.MAX_VALUE

  override fun getGainFactorAtSamplePosition(samplePosition: Long, sampleRate: Int): Float {
    val us = samplePosition * C.MICROS_PER_SECOND / sampleRate
    val ramp = when {
      us < fadeInUs -> us.toFloat() / fadeInUs
      us >= fadeOutStartUs -> (fadeOutUs - (us - fadeOutStartUs)).toFloat() / fadeOutUs
      else -> 1f
    }
    return volume * ramp.coerceIn(0f, 1f)
  }

  override fun isUnityUntil(samplePosition: Long, sampleRate: Int): Long {
    if (getGainFactorAtSamplePosition(samplePosition, sampleRate) != 1f) return C.TIME_UNSET
    val us = samplePosition * C.MICROS_PER_SECOND / sampleRate
    if (us < fadeInUs || us >= fadeOutStartUs) return samplePosition + 1
    if (fadeOutStartUs == Long.MAX_VALUE) return C.TIME_END_OF_SOURCE
    return maxOf(samplePosition + 1, fadeOutStartUs * sampleRate / C.MICROS_PER_SECOND)
  }
}
