package expo.modules.trimoengine

import android.net.Uri
import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.audio.AudioProcessor
import androidx.media3.common.audio.DefaultGainProvider
import androidx.media3.common.audio.GainProcessor
import androidx.media3.common.util.UnstableApi
import androidx.media3.transformer.EditedMediaItem
import androidx.media3.transformer.EditedMediaItemSequence
import androidx.media3.transformer.Effects

@OptIn(UnstableApi::class)
object AudioMix {
  fun processorsFor(segment: EngineSegment): List<AudioProcessor> =
    if (segment.isImage) emptyList() else gain(segment.volume)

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
      .setEffects(Effects(gain(clip.volume), emptyList()))
      .build()
  }

  private fun gain(volume: Float): List<AudioProcessor> =
    if (volume >= 1f) emptyList()
    else listOf(GainProcessor(DefaultGainProvider.Builder(volume.coerceAtLeast(0f)).build()))
}
