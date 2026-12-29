package expo.modules.trimoengine

import android.net.Uri
import androidx.annotation.OptIn
import androidx.media3.common.MediaItem
import androidx.media3.common.audio.AudioProcessor
import androidx.media3.common.util.Size
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.FrameDropEffect
import androidx.media3.transformer.Composition
import androidx.media3.transformer.EditedMediaItem
import androidx.media3.transformer.Effects

@OptIn(UnstableApi::class)
object CompositionFactory {
  fun build(
    timeline: EngineTimeline,
    renderWidth: Int,
    renderHeight: Int,
    exportFps: Int? = null,
    mixProcessors: List<AudioProcessor> = emptyList(),
  ): Composition? =
    build(LiveTimeline(timeline, exportFps ?: timeline.canvas.fps), renderWidth, renderHeight, exportFps, mixProcessors)

  fun build(
    live: LiveTimeline,
    renderWidth: Int,
    renderHeight: Int,
    exportFps: Int? = null,
    mixProcessors: List<AudioProcessor> = emptyList(),
  ): Composition? {
    val timeline = live.timeline
    if (timeline.segments.isEmpty()) return null
    val fps = live.fps
    val layered = OverlayLayers.isLayered(timeline)
    val frameDrop = exportFps?.let { listOf(FrameDropEffect.createDefaultFrameDropEffect(it.toFloat())) }.orEmpty()
    val items = timeline.segments.mapIndexed { index, segment ->
      val current = { live.timeline.segments[index] }
      val effects = Effects(
        AudioMix.processorsFor(segment, MainTrack.crossfadeUs(timeline.segments, index), current.takeIf { exportFps == null }),
        (if (segment.isImage) emptyList() else frameDrop) +
          FilterEffects.forSegment(current) +
          LookEffects.forItem { current().look } +
          FramingEffect(current, { live.timeline.background }, renderWidth, renderHeight) +
          ClipEffects.forSegment(current) +
          (if (layered) emptyList() else FilterEffects.forTimeline { live.timeline.filters }) +
          TransitionEffect.forSegment(timeline.segments, index) +
          (if (layered) emptyList() else live.textLayers[index].effects),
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
    val main = MainTrack.sequences(timeline, items)
    val builder = if (layered) {
      OverlayLayers.compose(live, main, Size(renderWidth, renderHeight), mixProcessors, exporting = exportFps != null)
    } else {
      Composition.Builder(main + AudioMix.sequences(timeline, live.takeIf { exportFps == null })).withMixProcessors(mixProcessors)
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
    removeVideo: Boolean = false,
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
      .setRemoveVideo(removeVideo)
      .setEffects(effects)
      .build()
  }
}

fun Composition.Builder.withMixProcessors(processors: List<AudioProcessor>): Composition.Builder =
  if (processors.isEmpty()) this else setEffects(Effects(processors, emptyList()))
