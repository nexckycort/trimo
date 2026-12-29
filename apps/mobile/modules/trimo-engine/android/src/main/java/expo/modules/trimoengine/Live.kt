package expo.modules.trimoengine

import android.graphics.Color
import androidx.annotation.OptIn
import androidx.media3.common.util.UnstableApi

class Cached<S : Any, T : Any>(private val compute: (S) -> T) {
  private var source: S? = null
  private lateinit var result: T

  fun of(next: S): T {
    if (next !== source) {
      source = next
      result = compute(next)
    }
    return result
  }
}

// The effects of a built composition read the timeline from here on every frame, so an edit that keeps its structure needs no new composition.
@OptIn(UnstableApi::class)
class LiveTimeline(private val built: EngineTimeline, val fps: Int) {
  @Volatile
  var timeline = built
    private set

  private val layered = OverlayLayers.isLayered(built)

  private val bitmaps = TextBitmaps(TEXT_BITMAP_BYTES, TextEntry::text, RenderedText::bytes) { text, size ->
    renderText(text, size.width, size.height)
  }

  val textLayers: List<TextLayer> =
    if (layered) listOf(TextLayer(built.texts, bitmaps))
    else built.segments.map { TextLayer(built.texts, bitmaps, it.startUs, it.startUs + it.durationUs) }

  var layers: LayerSettings? = null

  private var entries = built.texts.map { TextEntry(it, fps) }

  init {
    showTexts()
  }

  private fun accepts(next: EngineTimeline): Boolean =
    skeleton(next) == skeleton(timeline) &&
      OverlayLayers.isLayered(next) == layered &&
      textLayers.all { it.fits(next.texts) } &&
      next.overlays.indices.all { next.overlays[it].bakedScale <= built.overlays[it].bakedScale }

  // Layered graphs cannot replay a composed frame and buffered audio retains its volume, so paused edits seek instead.
  fun updateIfCompatible(next: EngineTimeline): Boolean? =
    if (accepts(next)) update(next) else null

  private fun update(next: EngineTimeline): Boolean {
    val known = entries.associateBy { it.text }
    entries = next.texts.map { known[it] ?: TextEntry(it, fps) }
    val replays = !layered && AudioMix.sameLevels(timeline, next)
    timeline = next
    showTexts()
    bitmaps.retain(entries.toSet())
    layers?.place(next)
    return replays
  }

  fun crop(atUs: Long, crop: FloatArray): Boolean {
    val shown = timeline.segments.indexOfLast { it.startUs <= atUs }
    return update(
      timeline.copy(
        segments = timeline.segments.mapIndexed { index, segment ->
          if (index == shown) segment.copy(framing = segment.framing.cropped(crop)) else segment
        },
      ),
    )
  }

  private fun showTexts() {
    entries.forEach { it.hidden = it.text.id in timeline.hiddenTextIds }
    textLayers.forEach { it.show(entries) }
  }

  private companion object {
    const val TEXT_BITMAP_BYTES = 32L * 1024 * 1024
    val FILTER = EngineFilter("", 1f)
    val TIMED_FILTER = EngineFilterSegment(0L, 0L, "", 1f)
    val PLACED = EngineTransform(0f, 0f, 1f, 0f, 1f)
    val CHROMA = EngineChroma(Color.BLACK, 0f, 0f, 0f)
    val MASK = EngineMask(MaskShape.CIRCLE, false, MaskRow(0f, 0f, 0f), MaskRow(0f, 0f, 0f), 0f, 0f, 0f, 0f)

    fun skeleton(timeline: EngineTimeline) = timeline.copy(
      segments = timeline.segments.map {
        it.copy(
          volume = 1f,
          fadeInUs = 0L,
          fadeOutUs = 0L,
          filter = FILTER.takeIf { _ -> FilterEffects.applies(it.filter) },
          effect = it.effect?.takeIf(ClipEffects::applies)?.copy(intensity = 1f),
          stabilize = null,
          look = skeleton(it.look),
          framing = SegmentFraming.FIT,
          mask = it.mask?.let { MASK },
        )
      },
      texts = emptyList(),
      hiddenTextIds = emptySet(),
      audio = timeline.audio.map { it.copy(volume = 1f, fadeInUs = 0L, fadeOutUs = 0L, duck = null) },
      overlays = timeline.overlays.map {
        it.copy(volume = 1f, transform = PLACED, keyframes = SegmentFraming.FIT.keyframes, look = skeleton(it.look))
      },
      background = timeline.background.copy(color = Color.BLACK),
      filters = timeline.filters.filter { FilterEffects.knows(it.kind) }.take(1).map { TIMED_FILTER },
    )

    fun skeleton(look: EngineLook) = look.copy(
      adjust = EngineAdjust(
        brightness = if (look.needsShader || !look.adjust.isColorNeutral) 1f else 0f,
        contrast = 0f,
        saturation = 0f,
        temperature = 0f,
        tint = 0f,
        vignette = if (look.adjust.vignette == 0f) 0f else 1f,
        highlights = if (look.adjust.isToned) 1f else 0f,
        sharpen = if (look.adjust.sharpen == 0f) 0f else 1f,
      ),
      lut = look.lut?.copy(intensity = 1f),
      chroma = look.chroma?.let { CHROMA },
      mask = look.mask?.let { MASK },
    )
  }
}
