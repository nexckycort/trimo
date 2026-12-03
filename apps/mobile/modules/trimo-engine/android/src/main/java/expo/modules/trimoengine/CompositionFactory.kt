package expo.modules.trimoengine

import android.net.Uri
import androidx.annotation.OptIn
import androidx.media3.common.MediaItem
import androidx.media3.common.util.Size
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
    textLayer: TextLayer = TextLayer(),
  ): Composition? {
    if (timeline.segments.isEmpty()) return null
    val presentation = Presentation.createForWidthAndHeight(
      renderWidth,
      renderHeight,
      Presentation.LAYOUT_SCALE_TO_FIT,
    )
    val fps = exportFps ?: timeline.canvas.fps
    val layered = OverlayLayers.isLayered(timeline)
    val frameDrop = exportFps?.let { listOf(FrameDropEffect.createDefaultFrameDropEffect(it.toFloat())) }.orEmpty()
    val items = timeline.segments.map { segment ->
      val effects = Effects(
        AudioMix.processorsFor(segment),
        FilterEffects.forSegment(segment) +
          presentation +
          LookEffects.forItem(segment.look) +
          (if (layered) emptyList() else TextOverlays.forSegment(timeline, segment, fps)) +
          (if (segment.isImage) emptyList() else frameDrop),
      )
      if (segment.isImage) {
        still(segment.uri, segment.durationUs, fps, effects)
      } else {
        ClipSpeed.apply(
          clippedVideo(segment.uri, segment.inUs, segment.outUs, segment.sourceDurationUs, effects),
          segment.speed,
          fps,
        )
      }
    }
    val main = EditedMediaItemSequence.withAudioAndVideoFrom(items)
    val builder = if (layered) {
      OverlayLayers.compose(timeline, main, Size(renderWidth, renderHeight), fps, textLayer)
    } else {
      Composition.Builder(listOf(main) + AudioMix.sequences(timeline))
    }
    return builder
      .experimentalSetForceAudioTrack(exportFps != null)
      .build()
  }

  fun still(uri: String, durationUs: Long, fps: Int, effects: Effects): EditedMediaItem {
    val mediaItem = MediaItem.Builder()
      .setUri(Uri.parse(uri))
      .setImageDurationMs(durationUs / 1000)
      .build()
    return EditedMediaItem.Builder(mediaItem)
      .setDurationUs(durationUs)
      .setFrameRate(fps)
      .setEffects(effects)
      .build()
  }

  fun clippedVideo(
    uri: String,
    inUs: Long,
    outUs: Long,
    sourceDurationUs: Long,
    effects: Effects,
  ): EditedMediaItem {
    val clipping = MediaItem.ClippingConfiguration.Builder()
      .setStartPositionUs(inUs)
      .setEndPositionUs(outUs)
      .build()
    val mediaItem = MediaItem.Builder()
      .setUri(Uri.parse(uri))
      .setClippingConfiguration(clipping)
      .build()
    return EditedMediaItem.Builder(mediaItem)
      .setDurationUs(maxOf(sourceDurationUs, outUs))
      .setEffects(effects)
      .build()
  }
}
