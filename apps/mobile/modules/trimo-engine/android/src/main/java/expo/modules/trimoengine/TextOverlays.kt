package expo.modules.trimoengine

import android.graphics.Bitmap
import androidx.annotation.OptIn
import androidx.media3.common.Effect
import androidx.media3.common.OverlaySettings
import androidx.media3.common.util.Size
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.BitmapOverlay
import androidx.media3.effect.OverlayEffect
import androidx.media3.effect.StaticOverlaySettings
import kotlin.math.ceil

@OptIn(UnstableApi::class)
object TextOverlays {
  // GLES 2.0 only guarantees 8 texture units, and the video frame takes one.
  private const val MAX_OVERLAYS_PER_EFFECT = 7

  fun entries(texts: List<EngineText>, fps: Int): List<TextEntry> = texts.map { TextEntry(it, fps) }

  fun effects(slots: List<TextSlot>): List<Effect> = slots.chunked(MAX_OVERLAYS_PER_EFFECT).map { OverlayEffect(it) }

  fun <T> lanes(items: List<T>, textOf: (T) -> EngineText): List<List<T>> {
    val lanes = mutableListOf<MutableList<T>>()
    items.sortedBy { textOf(it).startUs }.forEach { item ->
      val startUs = textOf(item).startUs
      val free = lanes.indexOfFirst { textOf(it.last()).endUs <= startUs }
      if (free < 0) lanes.add(mutableListOf(item)) else lanes[free].add(item)
    }
    return lanes
  }
}

@OptIn(UnstableApi::class)
class TextEntry(val text: EngineText, fps: Int) {
  @Volatile var hidden = false
  val settings = if (text.isAnimated) animatedTrack(fps) else staticTrack(fps)
  private var renderedSize = Size(0, 0)
  private var rendered = RenderedText.EMPTY

  @Synchronized
  fun rendered(size: Size): RenderedText {
    if (size == renderedSize) return rendered
    renderedSize = size
    rendered = renderText(text, size.width, size.height)
    return rendered
  }

  private fun staticTrack(fps: Int) = SettingsTrack.of(
    text.startUs,
    text.endUs,
    text.keyframes,
    fps,
    floatArrayOf(text.x, text.y, text.size),
  ) { values -> settings(values[0].toDouble(), values[1].toDouble(), (values[2] / text.maxSize).toDouble(), 1.0, 0.0) }

  private fun animatedTrack(fps: Int): SettingsTrack {
    val placement = FloatArray(3)
    val animation = TextAnimationState()
    val windows = listOfNotNull(
      text.startUs..(text.startUs + ceil(text.animInWindowUs).toLong()),
      (text.endUs - text.animOutWindowUs.toLong())..text.endUs,
      if (!text.animLoop.moves) null
      else (text.startUs + text.animInWindowUs.toLong())..(text.endUs - text.animOutWindowUs.toLong()),
      if (text.keyframes.isEmpty) null else text.keyframes.windowUs(text.startUs),
    )
    return SettingsTrack.sample(text.startUs, text.endUs, fps, windows) { timeUs ->
      text.placementAt(timeUs, placement)
      animation.evaluate(text, timeUs)
      settings(
        placement[0] + animation.dx,
        placement[1] + animation.dy,
        placement[2] / text.maxSize * animation.scale,
        animation.opacity,
        animation.rotation,
      )
    }
  }

  private fun settings(x: Double, y: Double, scale: Double, opacity: Double, turn: Double): OverlaySettings =
    StaticOverlaySettings.Builder()
      .setBackgroundFrameAnchor((x * 2 - 1).toFloat(), (1 - y * 2).toFloat())
      .setScale(scale.toFloat(), scale.toFloat())
      .setRotationDegrees(-text.rotation - turn.toFloat())
      .setAlphaScale(opacity.toFloat().coerceIn(0f, 1f))
      .build()
}

@OptIn(UnstableApi::class)
class TextSlot(entries: List<TextEntry>) : BitmapOverlay() {
  @Volatile var entries: List<TextEntry> = entries

  private var size = Size(0, 0)
  private val stage = TextStage()

  override fun configure(videoSize: Size) {
    size = videoSize
  }

  override fun getBitmap(presentationTimeUs: Long): Bitmap {
    val entry = activeAt(presentationTimeUs) ?: return EMPTY
    return stage.draw(entry.text, entry.rendered(size), presentationTimeUs)
  }

  override fun getOverlaySettings(presentationTimeUs: Long): OverlaySettings =
    activeAt(presentationTimeUs)?.settings?.at(presentationTimeUs) ?: HIDDEN

  private fun activeAt(timeUs: Long): TextEntry? {
    val current = entries
    for (index in current.indices) {
      val entry = current[index]
      if (timeUs >= entry.text.startUs && timeUs < entry.text.endUs) return if (entry.hidden) null else entry
    }
    return null
  }

  private companion object {
    val EMPTY: Bitmap = Bitmap.createBitmap(1, 1, Bitmap.Config.ARGB_8888)
    val HIDDEN: OverlaySettings = StaticOverlaySettings.Builder().setAlphaScale(0f).build()
  }
}

// Effects are fixed once a composition is built, so its slots stay and only the texts they show change.
@OptIn(UnstableApi::class)
class TextLayer(texts: List<EngineText>, private val startUs: Long = 0L, private val endUs: Long = Long.MAX_VALUE) {
  private val slots = List(laneCount(texts)) { TextSlot(emptyList()) }
  val effects: List<Effect> = TextOverlays.effects(slots)

  fun fits(texts: List<EngineText>) = laneCount(texts) <= slots.size

  fun show(entries: List<TextEntry>) {
    val lanes = TextOverlays.lanes(entries.filter { shows(it.text) }) { it.text }
    slots.forEachIndexed { index, slot -> slot.entries = lanes.getOrElse(index) { emptyList() } }
  }

  private fun laneCount(texts: List<EngineText>) = TextOverlays.lanes(texts.filter(::shows)) { it }.size

  private fun shows(text: EngineText) = text.startUs < endUs && text.endUs > startUs
}

private fun EngineText.placementAt(timeUs: Long, out: FloatArray) {
  if (keyframes.isEmpty) {
    out[0] = x
    out[1] = y
    out[2] = size
    return
  }
  keyframes.evaluate(timeUs - startUs, out)
}
