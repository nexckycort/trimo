package expo.modules.trimoengine

import android.net.Uri
import androidx.annotation.OptIn
import androidx.media3.common.Effect
import androidx.media3.common.MediaItem
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.FrameDropEffect
import androidx.media3.effect.Presentation
import androidx.media3.transformer.Composition
import androidx.media3.transformer.EditedMediaItem
import androidx.media3.transformer.EditedMediaItemSequence
import androidx.media3.transformer.Effects

@OptIn(UnstableApi::class)
object CompositionFactory {
  fun build(
    timeline: EngineTimeline,
    renderWidth: Int,
    renderHeight: Int,
    exportFps: Int? = null,
  ): Composition? {
    if (timeline.segments.isEmpty()) return null
    val presentation = Presentation.createForWidthAndHeight(
      renderWidth,
      renderHeight,
      Presentation.LAYOUT_SCALE_TO_FIT,
    )
    val imageEffects = Effects(emptyList(), listOf(presentation))
    val videoEffects = Effects(
      emptyList(),
      listOfNotNull<Effect>(
        exportFps?.let { FrameDropEffect.createDefaultFrameDropEffect(it.toFloat()) },
        presentation,
      ),
    )
    val fps = exportFps ?: timeline.canvas.fps
    val items = timeline.segments.map { segment ->
      if (segment.isImage) buildImage(segment, fps, imageEffects) else buildVideo(segment, videoEffects)
    }
    return Composition.Builder(EditedMediaItemSequence.withAudioAndVideoFrom(items))
      .experimentalSetForceAudioTrack(exportFps != null)
      .build()
  }

  private fun buildImage(segment: EngineSegment, fps: Int, effects: Effects): EditedMediaItem {
    val mediaItem = MediaItem.Builder()
      .setUri(Uri.parse(segment.uri))
      .setImageDurationMs(segment.durationUs / 1000)
      .build()
    return EditedMediaItem.Builder(mediaItem)
      .setDurationUs(segment.durationUs)
      .setFrameRate(fps)
      .setEffects(effects)
      .build()
  }

  private fun buildVideo(segment: EngineSegment, effects: Effects): EditedMediaItem {
    val clipping = MediaItem.ClippingConfiguration.Builder()
      .setStartPositionUs(segment.inUs)
      .setEndPositionUs(segment.outUs)
      .build()
    val mediaItem = MediaItem.Builder()
      .setUri(Uri.parse(segment.uri))
      .setClippingConfiguration(clipping)
      .build()
    return EditedMediaItem.Builder(mediaItem)
      .setDurationUs(maxOf(segment.sourceDurationUs, segment.outUs))
      .setEffects(effects)
      .build()
  }
}
