package expo.modules.trimoengine

import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.OverlaySettings
import androidx.media3.common.VideoCompositorSettings
import androidx.media3.common.util.Size
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.OverlayEffect
import androidx.media3.effect.Presentation
import androidx.media3.effect.StaticOverlaySettings
import androidx.media3.effect.TextureOverlay
import androidx.media3.transformer.Composition
import androidx.media3.transformer.EditedMediaItem
import androidx.media3.transformer.EditedMediaItemSequence
import androidx.media3.transformer.Effects
import kotlin.math.roundToInt

@OptIn(UnstableApi::class)
object OverlayLayers {
  fun isLayered(timeline: EngineTimeline) = timeline.overlays.isNotEmpty() || MainTrack.hasTransitions(timeline)

  // DefaultVideoCompositor draws input 0 on top, so a transparent clock leads and the main track comes last.
  fun compose(
    timeline: EngineTimeline,
    main: List<EditedMediaItemSequence>,
    outputSize: Size,
    fps: Int,
    textLayer: TextLayer,
  ): Composition.Builder {
    textLayer.texts = timeline.texts
    val lanes = lanes(timeline.overlays).asReversed()
    val clock = EditedMediaItemSequence.Builder(setOf(C.TRACK_TYPE_VIDEO))
      .addGap(timeline.durationUs)
      .build()
    val sequences = listOf(clock) +
      lanes.map { sequence(it, timeline.durationUs, outputSize.width, fps) } +
      main +
      AudioMix.sequences(timeline)
    val settings = LayerSettings(
      outputSize,
      lanes.map { lane -> lane.map { PlacedLayer.of(it, outputSize.width, fps) } },
      MainTrack.settings(timeline, fps),
    )
    return Composition.Builder(sequences)
      .setVideoCompositorSettings(settings)
      .setEffects(Effects(emptyList(), listOf(OverlayEffect(listOf<TextureOverlay>(textLayer)))))
  }

  private fun lanes(overlays: List<EngineOverlay>): List<List<EngineOverlay>> =
    overlays.fold(emptyList<List<EngineOverlay>>()) { stacked, overlay ->
      val target = stacked.indexOfLast { items -> items.any { it.overlaps(overlay) } } + 1
      if (target == stacked.size) stacked + listOf(listOf(overlay))
      else stacked.mapIndexed { index, items -> if (index == target) items + overlay else items }
    }.map { items -> items.sortedBy { it.startUs } }

  private fun EngineOverlay.overlaps(other: EngineOverlay) = startUs < other.endUs && other.startUs < endUs

  private fun sequence(
    lane: List<EngineOverlay>,
    durationUs: Long,
    outputWidth: Int,
    fps: Int,
  ): EditedMediaItemSequence {
    val trackTypes =
      if (lane.all { it.isImage }) setOf(C.TRACK_TYPE_VIDEO) else setOf(C.TRACK_TYPE_AUDIO, C.TRACK_TYPE_VIDEO)
    val builder = EditedMediaItemSequence.Builder(trackTypes)
    val endUs = lane.fold(0L) { cursorUs, overlay ->
      if (overlay.startUs > cursorUs) builder.addGap(overlay.startUs - cursorUs)
      builder.addItem(item(overlay, outputWidth, fps))
      overlay.endUs
    }
    // A finished input keeps its last frame in the compositor, so trailing gap frames are needed to hide it.
    if (durationUs > endUs) builder.addGap(durationUs - endUs)
    return builder.build()
  }

  private fun item(overlay: EngineOverlay, outputWidth: Int, fps: Int): EditedMediaItem {
    val base = baseSize(overlay, outputWidth)
    val presentation = Presentation.createForWidthAndHeight(
      base.width,
      base.height,
      Presentation.LAYOUT_STRETCH_TO_FIT,
    )
    val videoEffects = listOf(presentation) + LookEffects.forItem(overlay.look)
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
    val width = even(outputWidth * overlay.maxScale.coerceAtMost(1f))
    return Size(width, even(width * aspect))
  }

  private fun even(value: Float) = ((value / 2).roundToInt() * 2).coerceAtLeast(2)
}

@OptIn(UnstableApi::class)
private class PlacedLayer(val startUs: Long, val endUs: Long, val settings: SettingsTrack) {
  companion object {
    fun of(overlay: EngineOverlay, outputWidth: Int, fps: Int): PlacedLayer {
      val sizeRatio = outputWidth.toFloat() / OverlayLayers.baseSize(overlay, outputWidth).width
      val settings = SettingsTrack.of(
        overlay.startUs,
        overlay.endUs,
        overlay.keyframes,
        fps,
        overlay.transform.values(),
      ) { values ->
        val scale = values[2] * sizeRatio
        StaticOverlaySettings.Builder()
          .setBackgroundFrameAnchor((values[0] * 2 - 1).coerceIn(-1f, 1f), (1 - values[1] * 2).coerceIn(-1f, 1f))
          .setScale(scale, scale)
          .setRotationDegrees(-values[3])
          .setAlphaScale(values[4].coerceIn(0f, 1f))
          .build()
      }
      return PlacedLayer(overlay.startUs, overlay.endUs, settings)
    }
  }
}

@OptIn(UnstableApi::class)
private class LayerSettings(
  private val outputSize: Size,
  private val lanes: List<List<PlacedLayer>>,
  private val main: MainLaneSettings?,
) : VideoCompositorSettings {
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
