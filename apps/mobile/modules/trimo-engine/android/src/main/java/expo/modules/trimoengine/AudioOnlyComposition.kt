package expo.modules.trimoengine

import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.audio.AudioProcessor
import androidx.media3.common.util.UnstableApi
import androidx.media3.transformer.Composition
import androidx.media3.transformer.EditedMediaItemSequence
import androidx.media3.transformer.Effects

@OptIn(UnstableApi::class)
object AudioOnlyComposition {
  private val AUDIO = setOf(C.TRACK_TYPE_AUDIO)

  fun build(
    timeline: EngineTimeline,
    silentUris: Set<String>,
    mixProcessors: List<AudioProcessor> = emptyList(),
    forceAudioTrack: Boolean = false,
  ): Composition? {
    val laneCount = mainLaneCount(timeline)
    val main = (0 until laneCount).map { lane ->
      val builder = EditedMediaItemSequence.Builder(AUDIO)
      timeline.segments.indices.filter { it % laneCount == lane }.fold(0L) { cursorUs, index ->
        val segment = timeline.segments[index]
        if (segment.startUs > cursorUs) builder.addGap(segment.startUs - cursorUs)
        if (segment.isImage || segment.uri in silentUris) {
          builder.addGap(segment.durationUs)
        } else {
          builder.addItem(
            ClipSpeed.apply(
              CompositionFactory.clippedVideo(
                segment.uri,
                segment.inUs,
                segment.outUs,
                segment.sourceDurationUs,
                Effects(AudioMix.processorsFor(segment, MainTrack.crossfadeUs(timeline.segments, index)), emptyList()),
                removeVideo = true,
              ),
              segment.speed,
              timeline.canvas.fps,
            ),
          )
        }
        segment.startUs + segment.durationUs
      }
      builder.build()
    }
    val overlays = timeline.overlays.filter { !it.isImage && it.uri !in silentUris }.sortedBy { it.startUs }.map { overlay ->
      val lane = EditedMediaItemSequence.Builder(AUDIO)
      if (overlay.startUs > 0) lane.addGap(overlay.startUs)
      lane.addItem(
        CompositionFactory.clippedVideo(
          overlay.uri,
          overlay.inUs,
          overlay.outUs,
          overlay.sourceDurationUs,
          Effects(AudioMix.processorsFor(overlay), emptyList()),
          removeVideo = true,
        ),
      )
      lane.build()
    }
    val sequences = main + overlays + AudioMix.sequences(timeline)
    if (sequences.isEmpty()) return null
    return Composition.Builder(sequences)
      .withMixProcessors(mixProcessors)
      .experimentalSetForceAudioTrack(forceAudioTrack)
      .build()
  }

  fun videoUris(timeline: EngineTimeline): Set<String> =
    (timeline.segments.filter { !it.isImage }.map { it.uri } + timeline.overlays.filter { !it.isImage }.map { it.uri }).toSet()

  fun isSilent(timeline: EngineTimeline, silentUris: Set<String>) =
    timeline.audio.isEmpty() && silentUris.containsAll(videoUris(timeline))

  internal fun mainLaneCount(timeline: EngineTimeline) = when {
    timeline.segments.isEmpty() -> 0
    MainTrack.hasTransitions(timeline) -> 2
    else -> 1
  }
}
