package expo.modules.trimoengine

import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.util.UnstableApi
import androidx.media3.transformer.Composition
import androidx.media3.transformer.EditedMediaItemSequence
import androidx.media3.transformer.Effects

@OptIn(UnstableApi::class)
object AudioOnlyComposition {
  private val AUDIO = setOf(C.TRACK_TYPE_AUDIO)

  fun build(timeline: EngineTimeline): Composition? {
    if (timeline.segments.isEmpty()) return null
    val main = EditedMediaItemSequence.Builder(AUDIO)
    timeline.segments.forEach { segment ->
      if (segment.isImage) {
        main.addGap(segment.durationUs)
      } else {
        main.addItem(
          CompositionFactory.clippedVideo(
            segment.uri,
            segment.inUs,
            segment.outUs,
            segment.sourceDurationUs,
            Effects(AudioMix.processorsFor(segment), emptyList()),
          ),
        )
      }
    }
    val overlays = timeline.overlays.filter { !it.isImage }.sortedBy { it.startUs }.map { overlay ->
      val lane = EditedMediaItemSequence.Builder(AUDIO)
      if (overlay.startUs > 0) lane.addGap(overlay.startUs)
      lane.addItem(
        CompositionFactory.clippedVideo(
          overlay.uri,
          overlay.inUs,
          overlay.outUs,
          overlay.sourceDurationUs,
          Effects(AudioMix.gain(overlay.volume), emptyList()),
        ),
      )
      lane.build()
    }
    return Composition.Builder(listOf(main.build()) + overlays + AudioMix.sequences(timeline)).build()
  }
}
