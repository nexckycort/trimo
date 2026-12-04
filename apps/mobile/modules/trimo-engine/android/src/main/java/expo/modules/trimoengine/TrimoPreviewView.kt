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
import androidx.media3.effect.MultipleInputVideoGraph
import androidx.media3.transformer.Composition
import androidx.media3.transformer.CompositionPlayer
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

@OptIn(UnstableApi::class, ExperimentalApi::class)
class TrimoPreviewView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  val onTimeUpdate by EventDispatcher()
  val onPlaybackEnded by EventDispatcher()
  val onTimelineError by EventDispatcher()
  val onError by EventDispatcher()

  private val timeUpdate by lazy(LazyThreadSafetyMode.NONE) { onTimeUpdate }
  private val timePayload = HashMap<String, Any>(2)

  private val surfaceView = SurfaceView(context)
  private val handler = Handler(Looper.getMainLooper())

  private var player: CompositionPlayer? = null
  private var layeredPlayer = false
  private var playOnApply = false
  private var textLayer = TextLayer(0)
  private var buildGeneration = 0
  private var timeline: EngineTimeline? = null
  private var timelineJson: String? = null
  private var timelineDirty = false
  private var recoveries = 0
  private var hasComposition = false
  private var lastPositionMs = 0L

  private var pendingSeekMs = C.TIME_UNSET
  private var seekInFlight = false

  private var scrubbing = false
  private var scrubTargetMs = C.TIME_UNSET
  private var muted = false

  private var renderWidth = 0
  private var awaitingSurface = false

  private val tick = object : Runnable {
    override fun run() {
      val p = player ?: return
      emitTime(p.currentPosition)
      if (p.isPlaying) handler.postDelayed(this, TICK_MS)
    }
  }

  private val seekTimeout = Runnable { onSeekSettled() }

  private val resize = Runnable { applyTimeline() }

  private val applyPending = Runnable { if (!scrubbing) applyTimeline() }

  private val recover = Runnable {
    val positionMs = player?.currentPosition ?: lastPositionMs
    release()
    lastPositionMs = positionMs
    applyTimeline()
  }

  private val listener = object : Player.Listener {
    override fun onIsPlayingChanged(isPlaying: Boolean) {
      handler.removeCallbacks(tick)
      if (isPlaying) handler.post(tick) else player?.let { emitTime(it.currentPosition) }
    }

    override fun onPlaybackStateChanged(playbackState: Int) {
      when (playbackState) {
        Player.STATE_READY -> {
          recoveries = 0
          if (seekInFlight) onSeekSettled()
        }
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
      if (recoveries++ < MAX_RECOVERIES) handler.post(recover) else reportError(error)
    }
  }

  override val shouldUseAndroidLayout = true

  init {
    setBackgroundColor(Color.BLACK)
    addView(surfaceView)
  }

  fun setTimeline(json: String) {
    if (json == timelineJson) return
    timelineJson = json
    val parsed = try {
      EngineTimeline.parse(json)
    } catch (e: Exception) {
      Log.e(TAG, "Invalid timeline", e)
      onTimelineError(mapOf("message" to (e.message ?: "Invalid timeline")))
      return
    }
    val canvasChanged = parsed.canvas != timeline?.canvas
    timeline = parsed
    if (canvasChanged) requestLayout()
    if (!hasComposition) return applyTimeline()
    timelineDirty = true
    handler.removeCallbacks(applyPending)
    if (!scrubbing) handler.postDelayed(applyPending, TIMELINE_DEBOUNCE_MS)
  }

  fun play() {
    val p = player ?: run { playOnApply = true; return }
    if (p.playbackState == Player.STATE_ENDED) {
      if (layeredPlayer) return rebuildAt(0L, play = true)
      p.seekTo(0)
    }
    p.play()
  }

  fun pause() {
    playOnApply = false
    player?.pause()
  }

  fun seek(timeUs: Double) {
    pendingSeekMs = ceil(timeUs / 1000.0).toLong().coerceAtLeast(0L)
    if (scrubbing) scrubTargetMs = pendingSeekMs
    if (layeredPlayer) {
      if (!scrubbing) rebuildAt(pendingSeekMs)
      return
    }
    if (!seekInFlight) flushSeek()
  }

  fun setScrubbing(enabled: Boolean) {
    if (enabled == scrubbing) return
    scrubbing = enabled
    val p = player
    if (enabled) {
      scrubTargetMs = C.TIME_UNSET
      p?.let(::enterScrubbing)
      return
    }
    p?.setScrubbingModeEnabled(false)
    p?.volume = if (muted) 0f else 1f
    if (timelineDirty) handler.post(applyPending)
    if (scrubTargetMs == C.TIME_UNSET) return
    pendingSeekMs = scrubTargetMs
    scrubTargetMs = C.TIME_UNSET
    if (layeredPlayer) return rebuildAt(pendingSeekMs)
    if (!seekInFlight) flushSeek()
  }

  // Media3 1.11 never flushes the compositor of a multi-input player, so a seek back stalls it for good.
  private fun rebuildAt(positionMs: Long, play: Boolean = false) {
    val p = player ?: return
    if (!play && hasComposition && abs(p.currentPosition - positionMs) < SAME_POSITION_MS) {
      pendingSeekMs = C.TIME_UNSET
      return
    }
    release()
    pendingSeekMs = positionMs
    playOnApply = play
    applyTimeline()
    emitTime(positionMs)
  }

  fun setMuted(enabled: Boolean) {
    muted = enabled
    if (!scrubbing) player?.volume = if (enabled) 0f else 1f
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
    buildGeneration++
    val p = player ?: return
    lastPositionMs = p.currentPosition
    p.removeListener(listener)
    p.release()
    player = null
    hasComposition = false
    seekInFlight = false
    renderWidth = 0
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
    onSurfaceSized()
  }

  private fun onSurfaceSized() {
    val canvas = timeline?.canvas ?: return
    if (awaitingSurface) return applyTimeline()
    if (!hasComposition) return
    val targetWidth = renderWidthFor(canvas) ?: return
    if (abs(targetWidth - renderWidth) <= renderWidth * RESIZE_THRESHOLD) return
    handler.removeCallbacks(resize)
    handler.postDelayed(resize, RESIZE_DEBOUNCE_MS)
  }

  private fun renderWidthFor(canvas: EngineCanvas): Int? {
    val surfaceWidth = surfaceView.width
    val surfaceHeight = surfaceView.height
    if (canvas.width <= 0 || canvas.height <= 0 || surfaceWidth <= 0 || surfaceHeight <= 0) return null
    val surfaceScale = max(surfaceWidth.toFloat() / canvas.width, surfaceHeight.toFloat() / canvas.height)
    val capScale = MAX_PREVIEW_LONG_SIDE.toFloat() / max(canvas.width, canvas.height)
    val scale = min(1f, min(surfaceScale, capScale))
    return even(canvas.width * scale)
  }

  private fun even(value: Float) = ((value / 2).roundToInt() * 2).coerceAtLeast(2)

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

  private fun ensurePlayer(layered: Boolean): CompositionPlayer {
    player?.let { return it }
    val builder = CompositionPlayer.Builder(context)
    if (layered) builder.setVideoGraphFactory(MultipleInputVideoGraph.Factory())
    layeredPlayer = layered
    return builder.build().also {
      it.addListener(listener)
      it.setVideoSurfaceView(surfaceView)
      if (muted) it.volume = 0f
      if (scrubbing) enterScrubbing(it)
      player = it
    }
  }

  private fun enterScrubbing(p: CompositionPlayer) {
    p.volume = 0f
    if (!layeredPlayer) p.setScrubbingModeEnabled(true)
  }

  private fun applyTimeline() {
    val current = timeline ?: return
    if (!isAttachedToWindow && player == null) return
    handler.removeCallbacks(resize)
    handler.removeCallbacks(applyPending)
    timelineDirty = false
    val width = renderWidthFor(current.canvas)
    awaitingSurface = width == null
    if (width == null) return
    val height = even(width.toFloat() * current.canvas.height / current.canvas.width)
    val layered = OverlayLayers.isLayered(current)
    val textSlots = if (layered) CompositionFactory.textSlots(current) else 0
    val previous = player
    // A multi-input player stalls on a replaced composition just as it does on a seek back.
    if (previous != null && (layered || layeredPlayer || textSlots != textLayer.slotCount)) {
      playOnApply = playOnApply || previous.playWhenReady
      release()
    }
    if (player == null) textLayer = TextLayer(textSlots)
    val layer = textLayer
    val generation = ++buildGeneration
    builder.execute {
      val composition = try {
        CompositionFactory.build(current.withRealtimeMattes(), width, height, textLayer = layer)
      } catch (e: Exception) {
        Log.e(TAG, "Composition failed", e)
        handler.post { if (generation == buildGeneration) reportError(e) }
        return@execute
      }
      handler.post {
        if (generation == buildGeneration) applyComposition(current, composition, width, layered)
      }
    }
  }

  private fun applyComposition(current: EngineTimeline, composition: Composition?, width: Int, layered: Boolean) {
    if (composition == null) {
      player?.let {
        it.pause()
        lastPositionMs = 0L
      }
      return
    }
    val p = ensurePlayer(layered)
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
    renderWidth = width
    lastPositionMs = startMs
    if (playOnApply) {
      playOnApply = false
      p.play()
    }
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

  private fun reportError(error: Exception) {
    onError(mapOf("message" to (error.message ?: error.toString()), "uris" to emptyList<String>()))
  }

  private fun emitTime(positionMs: Long) {
    lastPositionMs = positionMs
    timePayload["timeUs"] = positionMs * 1000.0
    timeUpdate(timePayload)
  }

  private companion object {
    const val TAG = "TrimoPreviewView"
    const val TICK_MS = 100L
    const val SEEK_TIMEOUT_MS = 500L
    const val MAX_PREVIEW_LONG_SIDE = 1280
    const val RESIZE_THRESHOLD = 0.1f
    const val RESIZE_DEBOUNCE_MS = 250L
    const val TIMELINE_DEBOUNCE_MS = 120L
    const val MAX_RECOVERIES = 2
    const val SAME_POSITION_MS = 40L

    val builder: ExecutorService = Executors.newSingleThreadExecutor { Thread(it, "TrimoComposition") }
  }
}
