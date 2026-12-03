package expo.modules.trimoengine

import androidx.annotation.OptIn
import androidx.media3.common.Effect
import androidx.media3.common.util.UnstableApi

@OptIn(UnstableApi::class)
object TextOverlays {
  fun forSegment(timeline: EngineTimeline, segment: EngineSegment): List<Effect> = emptyList()
}
