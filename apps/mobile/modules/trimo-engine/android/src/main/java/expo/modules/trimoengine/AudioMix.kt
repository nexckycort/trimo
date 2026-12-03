package expo.modules.trimoengine

import androidx.annotation.OptIn
import androidx.media3.common.audio.AudioProcessor
import androidx.media3.common.util.UnstableApi
import androidx.media3.transformer.EditedMediaItemSequence

@OptIn(UnstableApi::class)
object AudioMix {
  fun processorsFor(segment: EngineSegment): List<AudioProcessor> = emptyList()

  fun sequences(timeline: EngineTimeline): List<EditedMediaItemSequence> = emptyList()
}
