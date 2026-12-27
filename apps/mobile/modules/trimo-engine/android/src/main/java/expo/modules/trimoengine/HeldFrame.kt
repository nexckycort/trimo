package expo.modules.trimoengine

import android.content.Context
import android.graphics.Bitmap
import android.os.Build
import android.os.Handler
import android.view.PixelCopy
import android.view.SurfaceView
import android.view.View
import android.widget.ImageView

// Nothing redraws a surface that changes between releasing a player and the next one's first frame, so a copy of the shown frame covers it.
class HeldFrame(
  context: Context,
  private val surfaceView: SurfaceView,
  private val handler: Handler,
  private val completions: Handler,
) {
  val view = ImageView(context).apply {
    scaleType = ImageView.ScaleType.FIT_XY
    visibility = View.GONE
  }
  var holding = false
    private set
  private var copying = false
  private var bitmap: Bitmap? = null

  init {
    // Behind another activity, such as the photo picker, the surface keeps its frame.
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
      surfaceView.setSurfaceLifecycle(SurfaceView.SURFACE_LIFECYCLE_FOLLOWS_ATTACHMENT)
    }
  }

  val drop = Runnable {
    holding = false
    view.visibility = View.GONE
    view.setImageDrawable(null)
  }

  fun hold(onHeld: () -> Unit) {
    if (copying) return
    val width = surfaceView.width
    val height = surfaceView.height
    val surface = surfaceView.holder.surface
    if (width <= 0 || height <= 0 || surface == null || !surface.isValid) {
      holding = true
      return onHeld()
    }
    val target = bitmap?.takeIf { it.width == width && it.height == height }
      ?: Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888).also { bitmap = it }
    copying = true
    PixelCopy.request(surfaceView, target, { result ->
      copying = false
      handler.removeCallbacks(drop)
      if (result == PixelCopy.SUCCESS) view.setImageBitmap(target)
      holding = true
      onHeld()
    }, completions)
  }

  // Only then: the copy's color conversion differs slightly from the surface's, and an unchanged surface still shows the frame.
  fun showIfHeld() {
    if (holding && view.drawable != null) view.visibility = View.VISIBLE
  }

  fun dropAfter(delayMs: Long) {
    if (holding) handler.postDelayed(drop, delayMs)
  }
}
