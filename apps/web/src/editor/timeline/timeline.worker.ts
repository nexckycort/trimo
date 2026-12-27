import type { MediaReply, MediaRequest } from '@trimo/web-engine'
import { createOverlay, drawOverlay, visiblePlayheadX } from './draw-overlay'
import { keyframeLitChanged } from './draw-shapes'
import { drawTimeline } from './draw-timeline'
import {
  beginGesture,
  type Gesture,
  draggedEndUs,
  endGesture,
  marqueeBand,
  NO_GESTURE,
  updateGesture,
} from './gesture'
import { hitTest, keyframeAt } from './hit-test'
import type { KeyAction } from './keys'
import { DRAG_THRESHOLD_PX, SNAP_PX } from './metrics'
import { applyTimelineOp, type TimelineOp } from './ops'
import {
  applyMarquee,
  clearPicked,
  copyClips,
  firstPicked,
  hasClipboard,
  pastedClips,
  pick,
  prunePicked,
  selectionTargets,
  selectPastedClips,
  togglePick,
} from './picked'
import { readPlayheadUs, stepFrameUs, writePlayheadUs } from './playhead'
import type {
  Cursor,
  PointerPhase,
  Size,
  TimelineCommand,
  TimelineEvent,
} from './protocol'
import { buildScene, type Scene, type TimelineSelection } from './scene'
import { snapTargets, snapTimeUs } from './snap'
import { drawable, state } from './state'
import { createFrameStats } from './stats'
import {
  clamp,
  edgeScrollPx,
  fitView,
  followPlayhead,
  pxToUs,
  scrollBy,
  scrollThumb,
  thumbStartUs,
  wheelScrollPx,
  wheelZoomFactor,
  xToUs,
  zoomAt,
  zoomLimits,
} from './view'

const KEY_ZOOM = 1.25
const VIEW_REPORT_MS = 300

const stats = createFrameStats()

const send = (event: TimelineEvent) => postMessage(event, { transfer: [] })

const contentUs = () => state.scene?.contentUs ?? 0

const limits = () =>
  zoomLimits(state.view.width, contentUs(), state.scene?.fps ?? 30)

const resolveSelection = () => {
  const selection = state.selection
  const scene = state.scene
  state.selectedLane = selection?.lane ?? null
  state.selectedIndex =
    !selection || !scene
      ? -1
      : selection.lane === 'clip' || selection.lane === 'transition'
        ? scene.clips.findIndex((clip) => clip.id === selection.id)
        : (scene.items.find(
            (item) => item.lane === selection.lane && item.id === selection.id
          )?.index ?? -1)
}

const setScene = (scene: Scene) => {
  state.scene = scene
  if (!state.fitted && state.view.width > 0) {
    state.view = fitView(state.view.width, scene.contentUs, scene.fps)
    state.fitted = true
  }
  state.view.startUs = scrollBy(state.view, 0, scene.contentUs)
  state.scrollY = clamp(
    state.scrollY,
    0,
    Math.max(0, scene.height - state.height)
  )
  prunePicked(scene)
  resolveSelection()
  state.dirty = true
}

const clearSelection = () => {
  clearPicked()
  select(null)
}

const promotePickedSelection = () => {
  const first = firstPicked()
  select(first ? { lane: first.lane, id: first.id } : null)
}

const select = (selection: TimelineSelection) => {
  const current = state.selection
  if (current?.lane === selection?.lane && current?.id === selection?.id) return
  state.selection = selection
  resolveSelection()
  send({ type: 'select', selection })
}

const seekTo = (timeUs: number) => {
  const scene = state.scene
  if (!scene || !state.playhead) return
  const nextUs = Math.round(clamp(timeUs, 0, scene.durationUs))
  if (nextUs === state.playheadUs && !state.follow) return
  state.follow = null
  state.playheadUs = nextUs
  writePlayheadUs(state.playhead, nextUs)
  send({ type: 'seek', timeUs: nextUs })
}

const commit = (op: TimelineOp) => {
  const scene = state.scene
  if (!scene || !state.labels) return
  const next = applyTimelineOp(scene.project, op)
  if (next === scene.project) return
  if (state.pressed) release('cancel')
  setScene(buildScene(next, state.labels))
  send({ type: 'commit', op })
}

const setCursor = (cursor: Cursor) => {
  if (cursor === state.cursor) return
  state.cursor = cursor
  send({ type: 'cursor', cursor })
}

const hitAt = (scene: Scene, x: number, y: number) =>
  hitTest(
    scene,
    state.view,
    state.scrollY,
    x,
    y,
    state.selectedLane === 'clip' ? state.selectedIndex : -1
  )

const keyframeUnder = (scene: Scene, x: number, y: number) =>
  keyframeAt(scene, state.view, state.scrollY, x, y, {
    lane: state.selectedLane,
    index: state.selectedIndex,
  })

const hoverCursor = (): Cursor => {
  const scene = state.scene
  if (!scene || state.pointerX < 0) return 'default'
  if (keyframeUnder(scene, state.pointerX, state.pointerY) !== null)
    return 'pointer'
  const hit = hitAt(scene, state.pointerX, state.pointerY)
  if (hit.kind === 'cut') return 'pointer'
  if (hit.kind !== 'item') return 'default'
  return hit.zone === 'body' ? 'grab' : 'ew-resize'
}

const followPointer = () => {
  const scene = state.scene
  if (!scene) return
  const us = xToUs(state.pointerX, state.view)
  if (state.gesture.type === 'scrub') {
    seekTo(
      snapTimeUs(
        us,
        state.scrubTargetsUs,
        pxToUs(SNAP_PX, state.view.pxPerSecond)
      )
    )
    return
  }
  state.gesture = updateGesture(
    state.gesture,
    scene,
    { us, x: state.pointerX, y: state.pointerY + state.scrollY },
    pxToUs(SNAP_PX, state.view.pxPerSecond)
  )
  if (state.gesture.type === 'move' || state.gesture.type === 'reorder')
    setCursor(state.gesture.armed ? 'grabbing' : 'grab')
  state.dirty = true
}

const press = (x: number, y: number, additive: boolean) => {
  const scene = state.scene
  if (!scene) return
  const keyUs = keyframeUnder(scene, x, y)
  state.pressedKeyframe = keyUs === null ? null : { us: keyUs, x, y }
  const hit = hitAt(scene, x, y)
  if (hit.kind === 'item') {
    const joined = !additive || togglePick(hit.lane, hit.id)
    if (joined) {
      if (!additive) clearPicked()
      pick(hit.lane, hit.id)
      select({ lane: hit.lane, id: hit.id })
    } else promotePickedSelection()
  }
  if (hit.kind === 'cut')
    select(
      state.selectedLane === 'transition' && state.selectedIndex === hit.index
        ? null
        : { lane: 'transition', id: hit.id }
    )
  if (hit.kind === 'empty' && !additive) clearSelection()
  state.pressed = true
  send({ type: 'gesture', active: true })
  state.gesture = beginGesture(
    hit,
    scene,
    state.playheadUs,
    {
      us: xToUs(x, state.view),
      x,
      y: y + state.scrollY,
    },
    additive
  )
  if (state.gesture.type === 'scrub') {
    state.scrubTargetsUs = snapTargets(scene, null, null)
    followPointer()
  }
  state.dirty = true
}

const applyMarqueeSelection = (
  gesture: Extract<Gesture, { type: 'marquee' }>
) => {
  const scene = state.scene
  const band = marqueeBand(gesture, state.view)
  if (!scene || !band) return
  applyMarquee(scene, band, gesture.add)
  if (!state.selection && state.picked.size) promotePickedSelection()
}

const release = (phase: PointerPhase) => {
  if (phase === 'up' && state.gesture.type === 'marquee')
    applyMarqueeSelection(state.gesture)
  const op = phase === 'up' ? endGesture(state.gesture) : null
  const key = phase === 'up' ? state.pressedKeyframe : null
  state.gesture = NO_GESTURE
  state.pressed = false
  state.pressedKeyframe = null
  send({ type: 'gesture', active: false })
  if (op) commit(op)
  if (
    key &&
    Math.abs(state.pointerX - key.x) < DRAG_THRESHOLD_PX &&
    Math.abs(state.pointerY - key.y) < DRAG_THRESHOLD_PX
  )
    seekTo(key.us)
  setCursor(hoverCursor())
  state.dirty = true
}

const pointer = (
  phase: PointerPhase,
  x: number,
  y: number,
  additive: boolean
) => {
  state.pointerX = phase === 'leave' && !state.pressed ? -1 : x
  state.pointerY = y
  state.hoverX = state.pointerX
  if (phase === 'down') press(x, y, additive)
  if (phase === 'move' && state.pressed) followPointer()
  if (phase === 'up' || phase === 'cancel') release(phase)
  if (!state.pressed) setCursor(hoverCursor())
}

const wheel = (command: Extract<TimelineCommand, { type: 'wheel' }>) => {
  const scene = state.scene
  if (!scene) return
  if (command.zoom)
    state.view = zoomAt(
      state.view,
      state.view.pxPerSecond * wheelZoomFactor(command.dy),
      command.x,
      limits(),
      scene.contentUs
    )
  const maxScrollY = Math.max(0, scene.height - state.height)
  const scroll = wheelScrollPx(command, maxScrollY > 0)
  if (scroll.y !== 0)
    state.scrollY = clamp(state.scrollY + scroll.y, 0, maxScrollY)
  if (scroll.x !== 0)
    state.view.startUs = scrollBy(state.view, scroll.x, scene.contentUs)
  if (state.pressed) followPointer()
  state.dirty = true
}

const zoomBy = (factor: number) => {
  const scene = state.scene
  if (!scene) return
  const playheadX =
    ((state.playheadUs - state.view.startUs) * state.view.pxPerSecond) /
    1_000_000
  const anchorX =
    playheadX >= 0 && playheadX <= state.view.width
      ? playheadX
      : state.view.width / 2
  state.view = zoomAt(
    state.view,
    state.view.pxPerSecond * factor,
    anchorX,
    limits(),
    scene.contentUs
  )
  state.dirty = true
}

const key = (action: KeyAction) => {
  const scene = state.scene
  if (!scene) return
  if (action === 'split')
    commit({
      type: 'split',
      atUs: state.playheadUs,
      newClipId: crypto.randomUUID(),
    })
  if (action === 'splitBack')
    commit({
      type: 'splitDelete',
      side: 'start',
      atUs: state.playheadUs,
      newClipId: crypto.randomUUID(),
    })
  if (action === 'splitForward')
    commit({
      type: 'splitDelete',
      side: 'end',
      atUs: state.playheadUs,
      newClipId: crypto.randomUUID(),
    })
  if (action === 'copy' || action === 'cut') {
    const targets = copyClips(scene, selectionTargets(state.selection))
    if (action === 'cut' && targets.length) {
      commit({ type: 'deleteMany', targets })
      clearSelection()
    }
  }
  if (action === 'paste' && hasClipboard()) {
    const { clips, newIds } = pastedClips()
    commit({ type: 'duplicate', clips, newIds })
    select(selectPastedClips(newIds))
  }
  if (action === 'selectAll') {
    scene.clips.forEach((clip) => pick('clip', clip.id))
    scene.items.forEach((item) => pick(item.lane, item.id))
    if (!state.selection && state.picked.size) promotePickedSelection()
  }
  if (action === 'delete') {
    const targets = selectionTargets(state.selection)
    if (targets.length) {
      commit({ type: 'deleteMany', targets })
      clearSelection()
    }
  }
  if (action === 'zoomIn') zoomBy(KEY_ZOOM)
  if (action === 'zoomOut') zoomBy(1 / KEY_ZOOM)
  if (action === 'fit') {
    state.view = fitView(state.view.width, scene.contentUs, scene.fps)
    state.scrollY = 0
  }
  if (action === 'stepBack')
    seekTo(stepFrameUs(state.playheadUs, scene.fps, -1))
  if (action === 'stepForward')
    seekTo(stepFrameUs(state.playheadUs, scene.fps, 1))
  if (action === 'stepBack' || action === 'stepForward')
    state.view.startUs = followPlayhead(
      state.view,
      state.playheadUs,
      scene.contentUs
    )
  if (action === 'cancel' && state.pressed) release('cancel')
  else if (action === 'cancel') clearSelection()
  state.dirty = true
}

const resize = (size: Size) => {
  const canvas = state.canvas
  state.width = size.width
  state.height = size.height
  state.dpr = size.dpr
  state.view.width = size.width
  const pixelWidth = Math.max(1, Math.round(size.width * size.dpr))
  const pixelHeight = Math.max(1, Math.round(size.height * size.dpr))
  if (canvas) {
    canvas.width = pixelWidth
    canvas.height = pixelHeight
  }
  if (state.overlayCanvas) {
    state.overlayCanvas.width = pixelWidth
    state.overlayCanvas.height = pixelHeight
  }
  if (state.overlay) state.overlay.stale = true
  const scene = state.scene
  if (scene && !state.fitted && size.width > 0) setScene(scene)
  if (scene) state.view.startUs = scrollBy(state.view, 0, scene.contentUs)
  state.scrollY = clamp(
    state.scrollY,
    0,
    Math.max(0, (scene?.height ?? 0) - size.height)
  )
  state.dirty = true
}

const request = (message: MediaRequest) => state.port?.postMessage(message)

const requestMedia = () => {
  const thumbnails = state.media.takeThumbnailRequests()
  if (thumbnails) request({ type: 'thumbnails', requests: thumbnails })
  const waveforms = state.media.takeWaveformRequests()
  if (waveforms) request({ type: 'waveforms', assetIds: waveforms })
}

const listenForMedia = (port: MessagePort) => {
  state.port = port
  port.addEventListener('message', (event: MessageEvent<MediaReply>) => {
    const reply = event.data
    if (reply.type === 'sources-ready')
      reply.assetIds.forEach(state.media.retry)
    if (reply.type === 'thumbnail')
      state.media.addThumbnail(reply.assetId, reply.sourceUs, reply.bitmap)
    if (reply.type === 'waveform')
      state.media.addWaveform(reply.assetId, reply.waveform)
    state.dirty = true
  })
  port.start()
}

const placePlayhead = (timeUs: number) => {
  const scene = state.scene
  if (!state.playhead) return
  const nextUs = Math.round(clamp(timeUs, 0, scene?.durationUs ?? timeUs))
  state.follow = null
  state.playheadUs = nextUs
  writePlayheadUs(state.playhead, nextUs)
  if (scene && !state.pressed) followTo(nextUs, scene.contentUs)
}

const followTo = (playheadUs: number, sceneUs: number) => {
  const startUs = followPlayhead(state.view, playheadUs, sceneUs)
  if (startUs === state.view.startUs) return
  state.view.startUs = startUs
  state.dirty = true
}

const reportView = (nowMs: number) => {
  const view = state.view
  const seen = state.viewSeen
  if (view.startUs !== seen.startUs || view.pxPerSecond !== seen.pxPerSecond) {
    state.viewSeen = { startUs: view.startUs, pxPerSecond: view.pxPerSecond }
    state.viewChangedMs = nowMs
    state.viewReported = false
  }
  if (state.viewReported || nowMs - state.viewChangedMs < VIEW_REPORT_MS) return
  state.viewReported = true
  send({ type: 'view', view: state.viewSeen })
}

const reportScroll = (scene: Scene) => {
  const thumb = scrollThumb(state.view, scene.contentUs)
  const shown = state.shownThumb
  if (
    thumb.start === shown.start &&
    thumb.size === shown.size &&
    state.scrollY === state.shownScrollY
  )
    return
  state.shownThumb = thumb
  state.shownScrollY = state.scrollY
  send({ type: 'scroll', thumb, y: state.scrollY })
}

const tick = (nowMs: number) => {
  requestAnimationFrame(tick)
  stats.frame(nowMs)
  const elapsedMs = state.lastFrameMs ? nowMs - state.lastFrameMs : 0
  state.lastFrameMs = nowMs
  const scene = state.scene
  if (!scene) return
  reportView(nowMs)
  if (state.follow && state.playhead) {
    const clockUs = readPlayheadUs(state.follow, state.playheadUs)
    if (clockUs !== state.playheadUs) writePlayheadUs(state.playhead, clockUs)
  }
  if (state.playhead) {
    const playheadUs = readPlayheadUs(state.playhead, state.playheadUs)
    if (playheadUs !== state.playheadUs) {
      state.playheadUs = playheadUs
      if (!state.pressed && !state.scrollHeld)
        followTo(playheadUs, scene.contentUs)
    }
  }
  if (state.pressed && state.gesture.type !== 'none') {
    const scrollPx = edgeScrollPx(state.pointerX, state.view.width, elapsedMs)
    if (scrollPx !== 0) {
      state.view.startUs = scrollBy(
        state.view,
        scrollPx,
        Math.max(scene.contentUs, draggedEndUs(state.gesture))
      )
      followPointer()
    }
  }
  if (!drawable(state)) return
  if (
    keyframeLitChanged(
      state.keyframesUs,
      state.drawnPlayheadUs,
      state.playheadUs
    )
  )
    state.dirty = true
  const startMs = performance.now()
  const based = state.dirty
  if (based) {
    state.dirty = false
    state.drawnPlayheadUs = state.playheadUs
    drawTimeline(state, state.dpr)
  }
  const overlaid = state.overlay
    ? drawOverlay(state.overlay, state, state.dpr)
    : false
  if (based || overlaid) stats.draw(performance.now() - startMs)
  const shownX = visiblePlayheadX(state.playheadUs, state.view)
  if (shownX !== state.shownPlayheadX) {
    state.shownPlayheadX = shownX
    send({ type: 'playhead', x: shownX })
  }
  if (!based) return
  reportScroll(scene)
  if (state.media.state.starved) state.dirty = true
  requestMedia()
}

addEventListener('message', (event: MessageEvent<TimelineCommand>) => {
  const command = event.data
  if (command.type === 'init') {
    state.canvas = command.canvas
    state.context = command.canvas.getContext('2d', { alpha: false })
    state.overlayCanvas = command.overlay
    const overlayContext = command.overlay.getContext('2d')
    state.overlay = overlayContext && createOverlay(overlayContext)
    state.playhead = command.playhead
    state.playheadUs = readPlayheadUs(command.playhead, 0)
    state.labels = command.labels
    state.palette = command.palette
    listenForMedia(command.media)
    if (command.view) {
      state.view = { ...command.view, width: 0 }
      state.fitted = true
    }
    resize(command.size)
    requestAnimationFrame(tick)
  }
  if (command.type === 'resize') resize(command.size)
  if (command.type === 'palette') {
    state.palette = command.palette
    if (state.overlay) state.overlay.stale = true
  }
  if (command.type === 'project' && state.labels) {
    if (state.pressed) release('cancel')
    setScene(buildScene(command.project, state.labels))
  }
  if (command.type === 'selection') {
    // The host echoes the worker's own select events back; only host-driven changes reset picked.
    if (
      command.selection?.lane === state.selection?.lane &&
      command.selection?.id === state.selection?.id
    )
      return
    clearPicked()
    state.selection = command.selection
    resolveSelection()
  }
  if (command.type === 'agentTouched') state.agentTouched = new Set(command.ids)
  if (command.type === 'pointer')
    pointer(command.phase, command.x, command.y, command.additive)
  if (command.type === 'wheel') wheel(command)
  if (command.type === 'key') key(command.action)
  if (command.type === 'scrollTo') {
    state.scrollHeld = command.held
    state.view.startUs = thumbStartUs(command.start, state.view, contentUs())
    if (state.pressed) followPointer()
  }
  if (command.type === 'follow') state.follow = command.clock
  if (command.type === 'seek') placePlayhead(command.timeUs)
  if (command.type === 'dropAt') dropAt(command)
  if (command.type !== 'pointer' && command.type !== 'seek') state.dirty = true
})

const dropAt = (command: Extract<TimelineCommand, { type: 'dropAt' }>) => {
  const scene = state.scene
  if (!scene) return
  const us = snapTimeUs(
    xToUs(command.x, state.view),
    snapTargets(scene, null, null),
    pxToUs(SNAP_PX, state.view.pxPerSecond)
  )
  send({
    type: 'drop',
    timeUs: clamp(us, 0, scene.durationUs),
    assetId: command.assetId,
  })
}

if (
  import.meta.env.VITE_TIMELINE_DEMO === 'true' ||
  import.meta.env.VITE_EDITOR_BENCH === 'true'
)
  stats.listen()
