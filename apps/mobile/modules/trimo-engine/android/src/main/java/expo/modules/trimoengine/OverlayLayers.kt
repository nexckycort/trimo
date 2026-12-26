package expo.modules.trimoengine

import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.OverlaySettings
import androidx.media3.common.VideoCompositorSettings
import androidx.media3.common.audio.AudioProcessor
import androidx.media3.common.util.Size
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.Presentation
import androidx.media3.effect.StaticOverlaySettings
import androidx.media3.transformer.Composition
import androidx.media3.transformer.EditedMediaItem
import androidx.media3.transformer.EditedMediaItemSequence
import androidx.media3.transformer.Effects
import kotlin.math.roundToInt

@OptIn(UnstableApi::class)
object OverlayLayers {
  fun isLayered(timeline: EngineTimeline) =
    timeline.overlays.isNotEmpty() || MainTrack.hasTransitions(timeline) || drawsPastVideo(timeline)

  // Texts and filters ride on the main clips' effects unless layered, and the gap after the last clip has none.
  private fun drawsPastVideo(timeline: EngineTimeline): Boolean {
    val endUs = MainTrack.endUs(timeline)
    return timeline.texts.any { it.endUs > endUs } || timeline.filters.any { it.endUs > endUs }
  }

  // DefaultVideoCompositor draws input 0 on top, so a transparent clock leads and the main track comes last.
  fun compose(
    live: LiveTimeline,
    main: List<EditedMediaItemSequence>,
    outputSize: Size,
    mixProcessors: List<AudioProcessor> = emptyList(),
  ): Composition.Builder {
    val timeline = live.timeline
    val fps = live.fps
    val cards = StillCards.indicesIn(timeline.overlays)
    val lanes = lanes(timeline.overlays.take(timeline.overlays.size - cards.count())).asReversed()
      .map { lane -> lane.map(timeline.overlays::indexOf) }
    val clock = EditedMediaItemSequence.Builder(setOf(C.TRACK_TYPE_VIDEO))
      .addGap(timeline.durationUs)
      .build()
    val sequences = listOf(clock) +
      lanes.map { sequence(live, it, outputSize.width) } +
      main +
      AudioMix.sequences(timeline)
    val settings = LayerSettings(outputSize, timeline, lanes, fps)
    live.layers = settings
    return Composition.Builder(sequences)
      .setVideoCompositorSettings(settings)
      .setEffects(
        Effects(
          mixProcessors,
          StillCards.effects(live, cards, outputSize) +
            FilterEffects.forTimeline { live.timeline.filters } +
            live.textLayers.single().effects,
        ),
      )
  }

  fun lanes(overlays: List<EngineOverlay>): List<List<EngineOverlay>> =
    overlays.fold(emptyList<List<EngineOverlay>>()) { stacked, overlay ->
      val target = stacked.indexOfLast { items -> items.any { it.overlaps(overlay) } } + 1
      if (target == stacked.size) stacked + listOf(listOf(overlay))
      else stacked.mapIndexed { index, items -> if (index == target) items + overlay else items }
    }.map { items -> items.sortedBy { it.startUs } }

  private fun EngineOverlay.overlaps(other: EngineOverlay) = startUs < other.endUs && other.startUs < endUs

  private fun sequence(live: LiveTimeline, lane: List<Int>, outputWidth: Int): EditedMediaItemSequence {
    val overlays = live.timeline.overlays
    val trackTypes =
      if (lane.all { overlays[it].isImage }) setOf(C.TRACK_TYPE_VIDEO) else setOf(C.TRACK_TYPE_AUDIO, C.TRACK_TYPE_VIDEO)
    val builder = EditedMediaItemSequence.Builder(trackTypes)
    val endUs = lane.fold(0L) { cursorUs, index ->
      val overlay = overlays[index]
      if (overlay.startUs > cursorUs) builder.addGap(overlay.startUs - cursorUs)
      builder.addItem(item(live, index, outputWidth))
      overlay.endUs
    }
    // A finished input keeps its last frame in the compositor, so trailing gap frames are needed to hide it.
    if (live.timeline.durationUs > endUs) builder.addGap(live.timeline.durationUs - endUs)
    return builder.build()
  }

  private fun item(live: LiveTimeline, index: Int, outputWidth: Int): EditedMediaItem {
    val overlay = live.timeline.overlays[index]
    val fps = live.fps
    val base = baseSize(overlay, outputWidth)
    val presentation = Presentation.createForWidthAndHeight(
      base.width,
      base.height,
      Presentation.LAYOUT_STRETCH_TO_FIT,
    )
    val videoEffects = listOf(presentation) + LookEffects.forItem { live.timeline.overlays[index].look }
    if (overlay.isImage) {
      return CompositionFactory.still(overlay.uri, overlay.durationUs, fps, Effects(emptyList(), videoEffects))
    }
    return CompositionFactory.clippedVideo(
      overlay.uri,
      overlay.inUs,
      overlay.outUs,
      overlay.sourceDurationUs,
      Effects(AudioMix.gain(overlay.volume), videoEffects),
    )
  }

  fun baseSize(overlay: EngineOverlay, outputWidth: Int): Size {
    val aspect =
      if (overlay.width > 0 && overlay.height > 0) overlay.height.toFloat() / overlay.width else 1f
    val width = even(outputWidth * overlay.bakedScale)
    return Size(width, even(width * aspect))
  }

  private fun even(value: Float) = ((value / 2).roundToInt() * 2).coerceAtLeast(2)
}

@OptIn(UnstableApi::class)
private class PlacedLayer(val startUs: Long, val endUs: Long, val settings: SettingsTrack) {
  companion object {
    fun of(overlay: EngineOverlay, built: EngineOverlay, outputSize: Size, fps: Int): PlacedLayer {
      val base = OverlayLayers.baseSize(built, outputSize.width)
      val sizeRatio = outputSize.width.toFloat() / base.width
      val settings = SettingsTrack.of(
        overlay.startUs,
        overlay.endUs,
        overlay.keyframes,
        fps,
        overlay.transform.values(),
      ) { values ->
        val scale = values[2] * sizeRatio
        val x = values[0] * 2 - 1
        val y = 1 - values[1] * 2
        StaticOverlaySettings.Builder()
          .setBackgroundFrameAnchor(x.coerceIn(-1f, 1f), y.coerceIn(-1f, 1f))
          .setOverlayFrameAnchor(
            anchorPast(x, scale * base.width / outputSize.width),
            anchorPast(y, scale * base.height / outputSize.height),
          )
          .setScale(scale, scale)
          .setRotationDegrees(-values[3])
          .setAlphaScale(values[4].coerceIn(0f, 1f))
          .build()
      }
      return PlacedLayer(overlay.startUs, overlay.endUs, settings)
    }

    private fun anchorPast(center: Float, halfSize: Float): Float =
      if (halfSize <= 0f) 0f else ((center.coerceIn(-1f, 1f) - center) / halfSize).coerceIn(-1f, 1f)
  }
}

@OptIn(UnstableApi::class)
class LayerSettings(
  private val outputSize: Size,
  private val built: EngineTimeline,
  private val laneOverlays: List<List<Int>>,
  private val fps: Int,
) : VideoCompositorSettings {
  private val main = MainTrack.settings(built, fps)

  @Volatile private var lanes = placed(built)

  fun place(timeline: EngineTimeline) {
    lanes = placed(timeline)
  }

  private fun placed(timeline: EngineTimeline) = laneOverlays.map { lane ->
    lane.map { PlacedLayer.of(timeline.overlays[it], built.overlays[it], outputSize, fps) }
  }

  override fun getOutputSize(inputSizes: List<Size>): Size = outputSize

  override fun getOverlaySettings(inputId: Int, presentationTimeUs: Long): OverlaySettings {
    if (inputId == 0) return HIDDEN
    val lane = lanes.getOrNull(inputId - 1)
      ?: return main?.at(inputId - 1 - lanes.size, presentationTimeUs) ?: FULL_FRAME
    for (index in lane.indices) {
      val layer = lane[index]
      if (presentationTimeUs >= layer.startUs && presentationTimeUs < layer.endUs) {
        return layer.settings.at(presentationTimeUs)
      }
    }
    return HIDDEN
  }

  private companion object {
    val HIDDEN: OverlaySettings = StaticOverlaySettings.Builder().setAlphaScale(0f).build()
    val FULL_FRAME: OverlaySettings = StaticOverlaySettings.Builder().build()
  }
}
