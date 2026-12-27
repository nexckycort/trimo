package expo.modules.trimoengine

import android.content.Context
import android.graphics.Color
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.Log
import android.view.SurfaceHolder
import android.view.SurfaceView
import android.view.View
import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.util.ExperimentalApi
import androidx.media3.common.util.UnstableApi
import androidx.media3.transformer.Composition
import androidx.media3.transformer.CompositionPlayer
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.max

@OptIn(UnstableApi::class, ExperimentalApi::class)
class TrimoPreviewView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  val onTimeUpdate by EventDispatcher()
  val onPlaybackEnded by EventDispatcher()
  val onTimelineError by EventDispatcher()
  val onError by EventDispatcher()
  val onTimelineApplied by EventDispatcher()

  private val timeUpdate by lazy(LazyThreadSafetyMode.NONE) { onTimeUpdate }
  private val timePayload = HashMap<String, Any>(2)

  private val surfaceView = SurfaceView(context)
  private val handler = Handler(Looper.getMainLooper())
  private val heldFrame = HeldFrame(context, surfaceView, handler)

  private var player: CompositionPlayer? = null
  private var playOnApply = false
  private var live: LiveTimeline? = null
  private var building = false
  private var buildGeneration = 0
  private var timeline: EngineTimeline? = null
  private var timelineJson: String? = null
  private var timelineDirty = false
  private var recoveries = 0
  private var hasComposition = false
  private var lastPositionMs = 0L

  private var pendingSeekMs = C.TIME_UNSET
  private var seekInFlight = false
  private var seekTargetMs = C.TIME_UNSET
  private var redrawPending = false
  private var replayPending = false
  private var seekShowsEdit = false
  private val redrawStep = RedrawStep()

  @Volatile private var scrubbing = false
  private var scrubTargetMs = C.TIME_UNSET
  private var muted = false

  private var renderWidth = 0
  var timelineRevision = 0
  private var appliedRevision = 0
  private var traceStartMs = 0L
  private var awaitingSurface = false
  private var awaitingFirstFrame = false
  private var prepareDeadlineMs = 0L
  private var redrawDeadlineMs = 0L
  private var surfaceRedrawPending = false

  private val builds = PreviewBuilds.pending()

  private val playback = PreviewPlayback(
    handler, { player }, { live?.timeline?.durationUs ?: 0L }, ::emitTime,
    { if (!scrubbing && !seekInFlight) seek((it + 1) * 1000.0) },
    { onPlaybackEnded(emptyMap<String, Any>()) },
  )

  private val seekTimeout = Runnable {
    EngineTrace.begin("seek-timeout")
    EngineTrace.end("seek-timeout")
    val showsEdit = seekShowsEdit
    onSeekSettled()
    if (!showsEdit) markApplied()
  }

  private val scrubPacing = ScrubSeekPacing(handler) { if (!seekInFlight) flushSeek() }

  internal val liveCrop = LiveCrop(handler, { live.takeUnless { building || timelineDirty } }, ::redraw)

  private val frameShown = Runnable { markApplied() }

  private val resize = Runnable { applyTimeline() }

  private val applyPending = Runnable { if (!scrubbing) applyTimeline() }

  // Fabric moves the editor by removing and adding it again; releasing at once would rebuild the player mid-start.
  private val detached = Runnable {
    release()
    heldFrame.drop.run()
  }

  private val recover = Runnable {
    val positionMs = player?.currentPosition ?: lastPositionMs
    release()
    lastPositionMs = positionMs
    applyTimeline()
  }

  private val listener = object : Player.Listener {
    override fun onIsPlayingChanged(isPlaying: Boolean) {
      playback.playingChanged(isPlaying)
    }

    override fun onPlaybackStateChanged(playbackState: Int) {
      when (playbackState) {
        Player.STATE_READY -> {
          trace("ready")
          recoveries = 0
        }
        Player.STATE_ENDED -> playback.ended()
        else -> Unit
      }
    }

    override fun onRenderedFirstFrame() {
      EngineActivity.proxyWindow.rendered()
      trace("frame")
      // Not on READY: seeking while the previous frame is still in flight can hang Media3's flush.
      awaitingFirstFrame = false
      redrawDeadlineMs = 0L
      heldFrame.dropAfter(REDRAW_FRAME_MS)
      if (seekInFlight && !redrawPending && scrubTargetMs == seekTargetMs) scrubTargetMs = C.TIME_UNSET
      if (seekInFlight) onSeekSettled()
      if (!seekInFlight) flushSeek()
      if (surfaceRedrawPending) onSurfaceRedrawn()
      if (timelineDirty) {
        handler.removeCallbacks(applyPending)
        handler.post(applyPending)
      }
      markApplied()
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
    surfaceView.holder.addCallback(object : SurfaceHolder.Callback {
      private var initial = true

      override fun surfaceCreated(holder: SurfaceHolder) = Unit
      // A changed surface is blank until the player redraws it; a player swap waits for that.
      override fun surfaceChanged(holder: SurfaceHolder, format: Int, width: Int, height: Int) {
        heldFrame.showIfHeld()
        val firstSize = initial
        initial = false
        if (!hasComposition || (firstSize && awaitingFirstFrame)) return
        surfaceRedrawPending = true
        redrawDeadlineMs = SystemClock.uptimeMillis() + SURFACE_REDRAW_MS
      }
      override fun surfaceDestroyed(holder: SurfaceHolder) = Unit
    })
    addView(surfaceView)
    addView(heldFrame.view)
  }

  fun setTimeline(json: String) {
    if (json == timelineJson) return
    timelineJson = json
    EngineTrace.begin("timeline")
    traceStartMs = SystemClock.uptimeMillis()
    trace("received")
    val parsed = try {
      EngineTimeline.parse(json)
    } catch (e: Exception) {
      Log.e(TAG, "Invalid timeline", e)
      EngineTrace.end("timeline")
      onTimelineError(mapOf("message" to (e.message ?: "Invalid timeline")))
      return
    }
    trace("parsed")
    Stabilizations.held(parsed)?.let { return show(it) }
    Stabilizations.holdThen(parsed) { held -> handler.post { if (timelineJson === json) show(held) } }
  }

  private fun show(parsed: EngineTimeline) {
    val canvasChanged = parsed.canvas != timeline?.canvas
    timeline = parsed
    if (canvasChanged) requestLayout()
    val layered = OverlayLayers.isLayered(parsed)
    if (!hasComposition) {
      EngineActivity.proxyWindow.opening(SystemClock.uptimeMillis(), layered)
      return applyTimeline()
    }
    val shown = live
    val next = parsed.withRealtimeMattes()
    if (shown != null && !timelineDirty && !building && shown.accepts(next)) {
      trace("accepted")
      val replays = shown.update(next)
      trace("updated")
      return redraw(replays)
    }
    trace("rebuild")
    timelineDirty = true
    handler.removeCallbacks(applyPending)
    if (scrubbing) return
    if ((layered && player?.playWhenReady != true) ||
      shown != null && (shown.timeline.durationUs != next.durationUs || shown.timeline.segments.size != next.segments.size)) {
      handler.post(applyPending)
      return
    }
    handler.postDelayed(applyPending, TIMELINE_DEBOUNCE_MS)
  }

  fun play() {
    trace("play")
    EngineTrace.begin("play")
    setScrubbing(false)
    if (pendingSeekMs != C.TIME_UNSET) flushSeek()
    val p = player ?: run { playOnApply = true; return }
    if (p.playbackState == Player.STATE_ENDED || p.currentPosition * 1000 >= (live?.timeline?.durationUs ?: 0L)) p.seekTo(0)
    p.play()
  }

  fun pause() {
    EngineTrace.end("play")
    playOnApply = false
    player?.pause()
  }

  fun seek(timeUs: Double) {
    val targetMs = ceil(timeUs / 1000.0).toLong().coerceAtLeast(0L)
    if (scrubbing) {
      EngineActivity.proxyWindow.scrub(SystemClock.uptimeMillis())
      scrubTargetMs = targetMs
    }
    if (isShowing(targetMs)) {
      pendingSeekMs = C.TIME_UNSET
      return emitTime(targetMs)
    }
    pendingSeekMs = targetMs
    if (!seekInFlight) flushSeek()
  }

  fun setScrubbing(enabled: Boolean) {
    if (enabled == scrubbing) return
    scrubbing = enabled
    scrubPacing.reset()
    EngineActivity.proxyWindow.scrub(SystemClock.uptimeMillis())
    if (enabled) {
      scrubTargetMs = C.TIME_UNSET
      player?.volume = 0f
      return
    }
    player?.volume = if (muted) 0f else 1f
    if (timelineDirty) handler.post(applyPending)
    val targetMs = scrubTargetMs
    scrubTargetMs = C.TIME_UNSET
    EngineTrace.begin("scrub-settle")
    if (targetMs == C.TIME_UNSET || isShowing(targetMs)) {
      if (targetMs != C.TIME_UNSET) pendingSeekMs = C.TIME_UNSET
      if (!seekInFlight) EngineTrace.end("scrub-settle")
      return
    }
    pendingSeekMs = targetMs
    if (!seekInFlight) flushSeek()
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
    EngineActivity.proxyWindow.reset()
    EngineTrace.end("timeline")
    builds.clear()
    releasePlayer()
  }

  private fun releasePlayer() {
    TRACED.forEach(EngineTrace::end)
    EngineActivity.previewPlaying = false
    scrubPacing.reset()
    liveCrop.reset()
    handler.removeCallbacksAndMessages(null)
    buildGeneration++
    val p = player ?: return
    if (p.playWhenReady) lastPositionMs = p.currentPosition
    p.removeListener(listener)
    p.release()
    player = null
    live = null
    building = false
    hasComposition = false
    awaitingFirstFrame = false
    surfaceRedrawPending = false
    seekInFlight = false
    redrawPending = false
    replayPending = false
    seekShowsEdit = false
    redrawStep.reset()
    renderWidth = 0
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    handler.removeCallbacks(detached)
    if (player == null && timeline != null) applyTimeline()
  }

  override fun onWindowVisibilityChanged(visibility: Int) {
    super.onWindowVisibilityChanged(visibility)
    if (visibility == View.VISIBLE && timelineDirty) handler.post(applyPending)
  }

  override fun onDetachedFromWindow() {
    handler.post(detached)
    super.onDetachedFromWindow()
  }

  override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
    setMeasuredDimension(
      View.MeasureSpec.getSize(widthMeasureSpec),
      View.MeasureSpec.getSize(heightMeasureSpec),
    )
    val (w, h) = fitToCanvas(timeline?.canvas, measuredWidth, measuredHeight)
    surfaceView.measure(
      View.MeasureSpec.makeMeasureSpec(w, View.MeasureSpec.EXACTLY),
      View.MeasureSpec.makeMeasureSpec(h, View.MeasureSpec.EXACTLY),
    )
  }

  override fun onLayout(changed: Boolean, l: Int, t: Int, r: Int, b: Int) {
    val width = r - l
    val height = b - t
    val (w, h) = fitToCanvas(timeline?.canvas, width, height)
    if (surfaceView.measuredWidth != w || surfaceView.measuredHeight != h) {
      surfaceView.measure(
        View.MeasureSpec.makeMeasureSpec(w, View.MeasureSpec.EXACTLY),
        View.MeasureSpec.makeMeasureSpec(h, View.MeasureSpec.EXACTLY),
      )
    }
    val left = (width - w) / 2
    val top = (height - h) / 2
    surfaceView.layout(left, top, left + w, top + h)
    heldFrame.view.layout(left, top, left + w, top + h)
    onSurfaceSized()
  }

  private fun onSurfaceSized() {
    val canvas = timeline?.canvas ?: return
    if (awaitingSurface || (player == null && !isAttachedToWindow)) return applyTimeline()
    if (!hasComposition) return
    val targetWidth = previewRenderWidth(canvas, surfaceView.width, surfaceView.height) ?: return
    if (abs(targetWidth - renderWidth) <= renderWidth * RESIZE_THRESHOLD) return
    trace("resize $renderWidth to $targetWidth")
    handler.removeCallbacks(resize)
    handler.postDelayed(resize, RESIZE_DEBOUNCE_MS)
  }

  private fun ensurePlayer(layered: Boolean): CompositionPlayer {
    player?.let { return it }
    return PreviewStartup.take(context, layered) { scrubbing }.also {
      it.addListener(listener)
      it.setVideoSurfaceView(surfaceView)
      if (muted || scrubbing) it.volume = 0f
      player = it
    }
  }

  private fun applyTimeline() {
    val current = timeline ?: return
    val key = PreviewBuildKey.of(current, surfaceView.width, surfaceView.height)
    // The composition needs no window, so it is built while the screen is still being attached.
    if (!isAttachedToWindow && player == null) {
      key?.let(builds::start)
      return
    }
    handler.removeCallbacks(resize)
    handler.removeCallbacks(applyPending)
    // Hidden behind another activity, nothing could redraw the surface when it comes back.
    if (player != null && windowVisibility != View.VISIBLE) {
      timelineDirty = true
      return
    }
    // Releasing a player that is still starting its decoders blocks this thread until Media3's release timeout.
    val nowMs = SystemClock.uptimeMillis()
    val waitMs = max(
      if (awaitingFirstFrame) prepareDeadlineMs - nowMs else 0L,
      if (player != null) redrawDeadlineMs - nowMs else 0L,
    )
    if (waitMs > 0) {
      trace("deferred")
      timelineDirty = true
      handler.postDelayed(applyPending, waitMs)
      return
    }
    timelineDirty = false
    awaitingSurface = key == null
    if (key == null) return
    val layered = OverlayLayers.isLayered(current)
    val previous = player
    if (previous != null && !heldFrame.holding) {
      building = true
      builds.start(key)
      val generation = buildGeneration
      return heldFrame.hold { if (generation == buildGeneration) applyTimeline() }
    }
    // A player fails or stalls on a replaced composition, so each one gets a new player.
    if (previous != null) {
      playOnApply = playOnApply || previous.playWhenReady
      releasePlayer()
    }
    val generation = ++buildGeneration
    building = true
    builds.take(key) { built ->
      if (generation != buildGeneration) return@take
      built.onSuccess { applyComposition(it.live, it.composition, key.width, layered) }.onFailure {
        building = false
        reportError(it as Exception)
      }
    }
  }

  private fun applyComposition(next: LiveTimeline, composition: Composition?, width: Int, layered: Boolean) {
    val current = next.timeline
    building = false
    live = next.takeIf { composition != null }
    if (composition == null) {
      player?.let {
        it.pause()
        lastPositionMs = 0L
      }
      awaitingFirstFrame = false
      handler.post(heldFrame.drop)
      markApplied()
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
    redrawPending = false
    replayPending = false
    seekShowsEdit = false
    redrawStep.reset()
    handler.removeCallbacks(seekTimeout)
    awaitingFirstFrame = true
    prepareDeadlineMs = SystemClock.uptimeMillis() + PREPARE_TIMEOUT_MS
    playback.transitions = MainTrack.hasTransitions(current)
    p.setComposition(composition, startMs)
    trace("composition set")
    if (p.playbackState == Player.STATE_IDLE) p.prepare()
    hasComposition = true
    renderWidth = width
    lastPositionMs = startMs
    if (playOnApply) {
      playOnApply = false
      p.play()
    }
  }

  // Media3 and replays redraw a changed surface with the next frame; a seek shows the current one.
  private fun onSurfaceRedrawn() {
    surfaceRedrawPending = false
    val p = player ?: return
    if (scrubbing || p.playWhenReady || seekInFlight || pendingSeekMs != C.TIME_UNSET) return
    val positionMs = p.currentPosition
    redrawPending = true
    redrawDeadlineMs = SystemClock.uptimeMillis() + SEEK_TIMEOUT_MS
    flushSeek()
    pendingSeekMs = positionMs
  }

  private fun redraw(replays: Boolean) {
    val p = player ?: return
    if (p.playWhenReady) return awaitFrame()
    if (replays) replayPending = true else redrawPending = true
    if (!seekInFlight) onSeekSettled()
  }

  private fun isShowing(positionMs: Long): Boolean {
    val p = player ?: return false
    if (!hasComposition || redrawPending) return false
    if (awaitingFirstFrame) return positionMs == lastPositionMs
    if (seekInFlight) return positionMs == seekTargetMs
    return !p.playWhenReady && p.playbackState == Player.STATE_READY &&
      p.currentPosition == positionMs
  }

  private fun flushSeek() {
    val p = player
    val target = pendingSeekMs
    if (p == null || !hasComposition || awaitingFirstFrame || (target == C.TIME_UNSET && !redrawPending)) return
    if (scrubbing && !redrawPending && !replayPending && scrubPacing.defer()) return
    val wantedMs = if (target == C.TIME_UNSET) p.currentPosition else target
    val inPlace = redrawPending && wantedMs == p.currentPosition
    if (!inPlace) redrawStep.reset()
    val positionMs = if (inPlace) redrawStep.targetMs(wantedMs, (live?.timeline?.durationUs ?: 0L) / 1000) else wantedMs
    seekShowsEdit = redrawPending || replayPending
    pendingSeekMs = C.TIME_UNSET
    redrawPending = false
    replayPending = false
    seekInFlight = true
    seekTargetMs = positionMs
    p.seekTo(positionMs)
    EngineTrace.begin("seek")
    trace("seek")
    if (target != C.TIME_UNSET) emitTime(target)
    handler.removeCallbacks(seekTimeout)
    handler.postDelayed(seekTimeout, SEEK_TIMEOUT_MS)
  }

  private fun onSeekSettled() {
    handler.removeCallbacks(seekTimeout)
    seekInFlight = false
    seekShowsEdit = false
    EngineTrace.end("seek")
    if (pendingSeekMs != C.TIME_UNSET || redrawPending) return flushSeek()
    EngineTrace.end("scrub-settle")
    if (!replayPending) return
    replayPending = false
    player?.experimentalRedrawLastFrame()
    trace("replay")
    awaitFrame()
  }

  // A redraw reports no rendered frame, so it counts as shown after about two display frames.
  private fun awaitFrame() {
    handler.removeCallbacks(frameShown)
    handler.postDelayed(frameShown, REDRAW_FRAME_MS)
  }

  private fun markApplied() {
    if (building || timelineDirty || seekInFlight || redrawPending || replayPending) return
    if (awaitingFirstFrame) return
    if (pendingSeekMs != C.TIME_UNSET) return
    EngineTrace.end("timeline")
    if (appliedRevision == timelineRevision) return
    appliedRevision = timelineRevision
    trace("applied")
    onTimelineApplied(mapOf("revision" to timelineRevision))
  }

  private fun trace(stage: String) = tracePreview(stage, traceStartMs)

  private fun reportError(error: Exception) {
    awaitingFirstFrame = false
    handler.post(heldFrame.drop)
    onError(mapOf("message" to previewErrorMessage(error), "uris" to emptyList<String>()))
  }

  private fun emitTime(positionMs: Long) {
    lastPositionMs = positionMs
    timePayload["timeUs"] = positionMs * 1000.0
    timeUpdate(timePayload)
  }

  private companion object {
    const val TAG = PREVIEW_TAG
    const val SEEK_TIMEOUT_MS = 500L
    const val MAX_RECOVERIES = 2
    const val PREPARE_TIMEOUT_MS = 5000L
    val TRACED = listOf("seek", "scrub-settle", "play")
  }
}
