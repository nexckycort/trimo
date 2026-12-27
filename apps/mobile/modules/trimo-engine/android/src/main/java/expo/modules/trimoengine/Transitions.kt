package expo.modules.trimoengine

import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.OverlaySettings
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.StaticOverlaySettings
import androidx.media3.transformer.EditedMediaItem
import androidx.media3.transformer.EditedMediaItemSequence
import org.json.JSONObject
import kotlin.math.PI
import kotlin.math.sin

@OptIn(UnstableApi::class)
internal val HIDDEN: OverlaySettings = StaticOverlaySettings.Builder().setAlphaScale(0f).build()

@OptIn(UnstableApi::class)
internal val FULL_FRAME: OverlaySettings = StaticOverlaySettings.Builder().build()

data class EngineTransition(val kind: String, val durationUs: Long) {
  val needsShader: Boolean get() = kind in SHADED

  companion object {
    fun parse(json: JSONObject?): EngineTransition? = json
      ?.let { EngineTransition(it.getString("kind"), it.getDouble("durationUs").toLong()) }
      ?.takeIf { it.durationUs > 0 }

    private val SHADED = setOf("wipe", "blur", "zoomBlur", "flash", "glitch")
  }
}

class TransitionWindow(
  val fromUs: Long,
  val toUs: Long,
  val transition: EngineTransition,
  val incoming: Boolean,
) {
  fun progress(timeUs: Long): Float = ((timeUs - fromUs).toFloat() / (toUs - fromUs)).coerceIn(0f, 1f)
}

// A/B roll: alternate clips go to two sequences so a transition can overlap them in the compositor.
@OptIn(UnstableApi::class)
object MainTrack {
  // DefaultVideoCompositor draws the lower input on top, and lane A comes first.
  const val TOP_LANE = 0

  fun hasTransitions(timeline: EngineTimeline) = timeline.segments.any { it.transition != null }

  fun laneOf(index: Int) = index % 2

  fun windowsOf(segments: List<EngineSegment>, index: Int): List<TransitionWindow> {
    val segment = segments[index]
    val incoming = segments.getOrNull(index - 1)?.transition?.let {
      TransitionWindow(segment.startUs, segment.startUs + it.durationUs, it, incoming = true)
    }
    val outgoing = segment.transition?.let {
      val endUs = segment.startUs + segment.durationUs
      TransitionWindow(endUs - it.durationUs, endUs, it, incoming = false)
    }
    return listOfNotNull(incoming, outgoing)
  }

  fun crossfadeUs(segments: List<EngineSegment>, index: Int): Pair<Long, Long> =
    (segments.getOrNull(index - 1)?.transition?.durationUs ?: 0L) to (segments[index].transition?.durationUs ?: 0L)

  fun endUs(timeline: EngineTimeline) = timeline.segments.lastOrNull()?.let { it.startUs + it.durationUs } ?: 0L

  fun sequences(timeline: EngineTimeline, items: List<EditedMediaItem>): List<EditedMediaItemSequence> {
    if (!hasTransitions(timeline)) {
      val builder = EditedMediaItemSequence.Builder(setOf(C.TRACK_TYPE_AUDIO, C.TRACK_TYPE_VIDEO))
      items.forEach(builder::addItem)
      return listOf(builder.padded(timeline, endUs(timeline)))
    }
    return listOf(0, 1).map { lane -> laneSequence(timeline, items, lane) }
  }

  private fun laneSequence(timeline: EngineTimeline, items: List<EditedMediaItem>, lane: Int): EditedMediaItemSequence {
    val builder = EditedMediaItemSequence.Builder(setOf(C.TRACK_TYPE_AUDIO, C.TRACK_TYPE_VIDEO))
    val endUs = timeline.segments.indices.filter { laneOf(it) == lane }.fold(0L) { cursorUs, index ->
      val segment = timeline.segments[index]
      if (segment.startUs > cursorUs) builder.addGap(segment.startUs - cursorUs)
      builder.addItem(items[index])
      segment.startUs + segment.durationUs
    }
    return builder.padded(timeline, endUs)
  }

  // A finished input keeps its last frame in the compositor, and the project can outlast its video, so trailing gap frames show black until its end.
  private fun EditedMediaItemSequence.Builder.padded(timeline: EngineTimeline, endUs: Long): EditedMediaItemSequence {
    if (timeline.durationUs > endUs) addGap(timeline.durationUs - endUs)
    return build()
  }

  fun settings(timeline: EngineTimeline, fps: Int): MainLaneSettings? {
    if (!hasTransitions(timeline)) return null
    val segments = timeline.segments
    return MainLaneSettings(
      Array(2) { lane ->
        segments.indices.filter { laneOf(it) == lane }
          .flatMap { listOf(segments[it].startUs, segments[it].startUs + segments[it].durationUs) }
          .toLongArray()
      },
      Array(2) { lane ->
        segments.indices.filter { laneOf(it) == lane }
          .flatMap { index -> windowsOf(segments, index) }
          .map { window ->
            val span = window.fromUs..window.toUs
            PlacedWindow(window.fromUs, window.toUs, SettingsTrack.sample(window.fromUs, window.toUs, fps, listOf(span)) { timeUs ->
              TransitionSettings.at(window, window.progress(timeUs), lane == TOP_LANE)
            })
          }
          .toTypedArray()
      },
    )
  }
}

class PlacedWindow(val fromUs: Long, val toUs: Long, val track: SettingsTrack)

@OptIn(UnstableApi::class)
class MainLaneSettings(
  private val spans: Array<LongArray>,
  private val windows: Array<Array<PlacedWindow>>,
) {
  fun at(lane: Int, timeUs: Long): OverlaySettings {
    val laneWindows = windows.getOrNull(lane) ?: return FULL_FRAME
    for (window in laneWindows) {
      if (timeUs >= window.fromUs && timeUs < window.toUs) return window.track.at(timeUs)
    }
    val laneSpans = spans[lane]
    var index = 0
    while (index < laneSpans.size) {
      if (timeUs >= laneSpans[index] && timeUs < laneSpans[index + 1]) return FULL_FRAME
      index += 2
    }
    return HIDDEN
  }
}

@OptIn(UnstableApi::class)
object TransitionSettings {
  private const val ZOOM = 1f
  private const val SPIN_SHRINK = 0.5f

  fun at(window: TransitionWindow, progress: Float, top: Boolean): OverlaySettings {
    val incoming = window.incoming
    val builder = StaticOverlaySettings.Builder()
    val crossfade = when {
      !top -> 1f
      incoming -> progress
      else -> 1f - progress
    }
    when (window.transition.kind) {
      "fade" -> builder.setAlphaScale((if (incoming) 2 * progress - 1 else 1 - 2 * progress).coerceIn(0f, 1f))
      "slideLeft" -> builder.offset(if (incoming) 2 * (1 - progress) else -2 * progress, 0f)
      "slideRight" -> builder.offset(if (incoming) -2 * (1 - progress) else 2 * progress, 0f)
      "slideUp" -> builder.offset(0f, if (incoming) -2 * (1 - progress) else 2 * progress)
      "slideDown" -> builder.offset(0f, if (incoming) 2 * (1 - progress) else -2 * progress)
      "zoomIn" -> {
        builder.setAlphaScale(crossfade)
        if (!incoming) builder.setScale(1 + ZOOM * progress, 1 + ZOOM * progress)
      }
      "zoomOut" -> {
        builder.setAlphaScale(crossfade)
        if (incoming) builder.setScale(1 + ZOOM * (1 - progress), 1 + ZOOM * (1 - progress))
      }
      "zoomBlur" -> {
        builder.setAlphaScale(crossfade)
        val zoom = 1 + ZOOM * if (incoming) 1 - progress else progress
        builder.setScale(zoom, zoom)
      }
      "spin" -> {
        builder.setAlphaScale(crossfade)
        val shrink = 1 - SPIN_SHRINK * sin(PI.toFloat() * progress)
        builder.setScale(shrink, shrink)
        // Media3 turns counter-clockwise.
        builder.setRotationDegrees(-(180f * progress - if (incoming) 180f else 0f))
      }
      "flash", "glitch" -> if (top) builder.setAlphaScale(if (incoming == progress >= 0.5f) 1f else 0f)
      "wipe" -> Unit
      else -> builder.setAlphaScale(crossfade)
    }
    return builder.build()
  }

  // An anchor is limited to [-1, 1], so a full-frame shift splits between the background and the overlay anchors.
  private fun StaticOverlaySettings.Builder.offset(x: Float, y: Float) =
    setBackgroundFrameAnchor(x / 2, y / 2).setOverlayFrameAnchor(-x / 2, -y / 2)
}
