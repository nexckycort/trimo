package expo.modules.trimoengine

import android.content.Context
import android.graphics.Color
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.view.SurfaceView
import android.view.View
import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.util.ExperimentalApi
import androidx.media3.common.util.UnstableApi
import androidx.media3.transformer.CompositionPlayer
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView
import kotlin.math.roundToInt

@OptIn(UnstableApi::class, ExperimentalApi::class)
class TrimoPreviewView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  val onTimeUpdate by EventDispatcher()
  val onPlaybackEnded by EventDispatcher()

  private val surfaceView = SurfaceView(context)
  private val handler = Handler(Looper.getMainLooper())

  private var player: CompositionPlayer? = null
  private var timeline: EngineTimeline? = null
  private var hasComposition = false
  private var lastPositionMs = 0L

  private var pendingSeekMs = C.TIME_UNSET
  private var seekInFlight = false

  private val tick = object : Runnable {
    override fun run() {
      val p = player ?: return
      emitTime(p.currentPosition)
      if (p.isPlaying) handler.postDelayed(this, TICK_MS)
    }
  }

  private val seekTimeout = Runnable { onSeekSettled() }

  private val listener = object : Player.Listener {
    override fun onIsPlayingChanged(isPlaying: Boolean) {
      handler.removeCallbacks(tick)
      if (isPlaying) handler.post(tick) else player?.let { emitTime(it.currentPosition) }
    }

    override fun onPlaybackStateChanged(playbackState: Int) {
      when (playbackState) {
        Player.STATE_READY -> if (seekInFlight) onSeekSettled()
        Player.STATE_ENDED -> {
          player?.let { emitTime(it.currentPosition) }
          onPlaybackEnded(emptyMap<String, Any>())
        }
        else -> Unit
      }
    }

    override fun onRenderedFirstFrame() {
      if (seekInFlight) onSeekSettled()
    }

    override fun onPlayerError(error: PlaybackException) {
      Log.e(TAG, "Playback error", error)
      seekInFlight = false
      pendingSeekMs = C.TIME_UNSET
    }
  }

  override val shouldUseAndroidLayout = true

  init {
    setBackgroundColor(Color.BLACK)
    addView(surfaceView)
  }

  fun setTimeline(json: String) {
    val parsed = try {
      EngineTimeline.parse(json)
    } catch (e: Exception) {
      Log.e(TAG, "Invalid timeline", e)
      return
    }
    val canvasChanged = parsed.canvas != timeline?.canvas
    timeline = parsed
    if (canvasChanged) requestLayout()
    applyTimeline()
  }

  fun play() {
    val p = player ?: return
    if (p.playbackState == Player.STATE_ENDED) p.seekTo(0)
    p.play()
  }

  fun pause() {
    player?.pause()
  }

  fun seek(timeUs: Double) {
    pendingSeekMs = (timeUs / 1000.0).toLong().coerceAtLeast(0L)
    if (!seekInFlight) flushSeek()
  }

  fun getCurrentTimeUs(): Double {
    val ms = when {
      pendingSeekMs != C.TIME_UNSET -> pendingSeekMs
      player != null -> player!!.currentPosition
      else -> lastPositionMs
    }
    return ms * 1000.0
  }

  fun release() {
    handler.removeCallbacksAndMessages(null)
    val p = player ?: return
    lastPositionMs = p.currentPosition
    p.removeListener(listener)
    p.release()
    player = null
    hasComposition = false
    seekInFlight = false
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    if (player == null && timeline != null) applyTimeline()
  }

  override fun onDetachedFromWindow() {
    release()
    super.onDetachedFromWindow()
  }

  override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
    setMeasuredDimension(
      View.MeasureSpec.getSize(widthMeasureSpec),
      View.MeasureSpec.getSize(heightMeasureSpec),
    )
    val (w, h) = fitSize(measuredWidth, measuredHeight)
    surfaceView.measure(
      View.MeasureSpec.makeMeasureSpec(w, View.MeasureSpec.EXACTLY),
      View.MeasureSpec.makeMeasureSpec(h, View.MeasureSpec.EXACTLY),
    )
  }

  override fun onLayout(changed: Boolean, l: Int, t: Int, r: Int, b: Int) {
    val width = r - l
    val height = b - t
    val (w, h) = fitSize(width, height)
    if (surfaceView.measuredWidth != w || surfaceView.measuredHeight != h) {
      surfaceView.measure(
        View.MeasureSpec.makeMeasureSpec(w, View.MeasureSpec.EXACTLY),
        View.MeasureSpec.makeMeasureSpec(h, View.MeasureSpec.EXACTLY),
      )
    }
    val left = (width - w) / 2
    val top = (height - h) / 2
    surfaceView.layout(left, top, left + w, top + h)
  }

  private fun fitSize(width: Int, height: Int): Pair<Int, Int> {
    val canvas = timeline?.canvas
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

  private fun ensurePlayer(): CompositionPlayer {
    player?.let { return it }
    return CompositionPlayer.Builder(context).build().also {
      it.addListener(listener)
      it.setVideoSurfaceView(surfaceView)
      player = it
    }
  }

  private fun applyTimeline() {
    val current = timeline ?: return
    if (!isAttachedToWindow && player == null) return
    val composition = CompositionFactory.build(current)
    if (composition == null) {
      player?.let {
        it.pause()
        lastPositionMs = 0L
      }
      return
    }
    val p = ensurePlayer()
    val positionMs = when {
      pendingSeekMs != C.TIME_UNSET -> pendingSeekMs
      hasComposition -> p.currentPosition
      else -> lastPositionMs
    }
    val maxMs = (current.durationUs / 1000).coerceAtLeast(0L)
    val startMs = positionMs.coerceIn(0L, maxMs)
    pendingSeekMs = C.TIME_UNSET
    seekInFlight = false
    handler.removeCallbacks(seekTimeout)
    p.setComposition(composition, startMs)
    if (p.playbackState == Player.STATE_IDLE) p.prepare()
    hasComposition = true
    lastPositionMs = startMs
  }

  private fun flushSeek() {
    val p = player
    val target = pendingSeekMs
    if (p == null || !hasComposition || target == C.TIME_UNSET) return
    pendingSeekMs = C.TIME_UNSET
    seekInFlight = true
    p.seekTo(target)
    emitTime(target)
    handler.removeCallbacks(seekTimeout)
    handler.postDelayed(seekTimeout, SEEK_TIMEOUT_MS)
  }

  private fun onSeekSettled() {
    handler.removeCallbacks(seekTimeout)
    seekInFlight = false
    if (pendingSeekMs != C.TIME_UNSET) flushSeek()
  }

  private fun emitTime(positionMs: Long) {
    lastPositionMs = positionMs
    onTimeUpdate(mapOf("timeUs" to positionMs * 1000.0))
  }

  private companion object {
    const val TAG = "TrimoPreviewView"
    const val TICK_MS = 33L
    const val SEEK_TIMEOUT_MS = 500L
  }
}
