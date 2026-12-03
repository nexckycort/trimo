package expo.modules.trimoengine

import android.net.Uri
import androidx.annotation.OptIn
import androidx.media3.common.MediaItem
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.Presentation
import androidx.media3.transformer.Composition
import androidx.media3.transformer.EditedMediaItem
import androidx.media3.transformer.EditedMediaItemSequence
import androidx.media3.transformer.Effects

@OptIn(UnstableApi::class)
object CompositionFactory {
  fun build(timeline: EngineTimeline, renderWidth: Int, renderHeight: Int): Composition? {
    if (timeline.segments.isEmpty()) return null
    val effects = Effects(
      emptyList(),
      listOf(
        Presentation.createForWidthAndHeight(
          renderWidth,
          renderHeight,
          Presentation.LAYOUT_SCALE_TO_FIT,
        ),
      ),
    )
    val items = timeline.segments.map { segment -> buildItem(segment, timeline.canvas.fps, effects) }
    val sequence = EditedMediaItemSequence.withAudioAndVideoFrom(items)
    return Composition.Builder(sequence).build()
  }

  private fun buildItem(segment: EngineSegment, fps: Int, effects: Effects): EditedMediaItem {
    val uri = Uri.parse(segment.uri)
    if (segment.isImage) {
      val mediaItem = MediaItem.Builder()
        .setUri(uri)
        .setImageDurationMs(segment.durationUs / 1000)
        .build()
      return EditedMediaItem.Builder(mediaItem)
        .setDurationUs(segment.durationUs)
        .setFrameRate(fps)
        .setEffects(effects)
        .build()
    }
    val clipping = MediaItem.ClippingConfiguration.Builder()
      .setStartPositionUs(segment.inUs)
      .setEndPositionUs(segment.outUs)
      .build()
    val mediaItem = MediaItem.Builder()
      .setUri(uri)
      .setClippingConfiguration(clipping)
      .build()
    return EditedMediaItem.Builder(mediaItem)
      .setDurationUs(maxOf(segment.sourceDurationUs, segment.outUs))
      .setEffects(effects)
      .build()
  }
}
