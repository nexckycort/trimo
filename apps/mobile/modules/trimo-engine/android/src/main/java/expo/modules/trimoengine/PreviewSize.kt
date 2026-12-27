package expo.modules.trimoengine

import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

internal const val MAX_PREVIEW_LONG_SIDE = 1280

internal fun previewRenderWidth(canvas: EngineCanvas, surfaceWidth: Int, surfaceHeight: Int): Int? {
  if (canvas.width <= 0 || canvas.height <= 0 || surfaceWidth <= 0 || surfaceHeight <= 0) return null
  val surfaceScale = max(surfaceWidth.toFloat() / canvas.width, surfaceHeight.toFloat() / canvas.height)
  val capScale = MAX_PREVIEW_LONG_SIDE.toFloat() / max(canvas.width, canvas.height)
  val scale = min(1f, min(surfaceScale, capScale))
  return evenSize(canvas.width * scale)
}

internal fun evenSize(value: Float) = ((value / 2).roundToInt() * 2).coerceAtLeast(2)

internal fun fitToCanvas(canvas: EngineCanvas?, width: Int, height: Int): Pair<Int, Int> {
  if (canvas == null || canvas.width <= 0 || canvas.height <= 0 || width <= 0 || height <= 0) {
    return width to height
  }
  val aspect = canvas.width.toFloat() / canvas.height
  return if (width.toFloat() / height > aspect) {
    (height * aspect).roundToInt() to height
  } else {
    width to (width / aspect).roundToInt()
  }
}

internal const val RESIZE_THRESHOLD = 0.1f
internal const val RESIZE_DEBOUNCE_MS = 250L
internal const val TIMELINE_DEBOUNCE_MS = 120L
internal const val REDRAW_FRAME_MS = 40L
internal const val SURFACE_REDRAW_MS = 2000L
