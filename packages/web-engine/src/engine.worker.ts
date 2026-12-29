import type {
  EngineOverlay,
  EngineSegment,
  EngineTimeline,
  EngineTransition,
} from '@trimo/core'
import {
  EPOCH,
  LATENCY_US,
  PLAYING,
  transportFrame,
  VIDEO_HOLD,
} from '@trimo/web-audio/transport'
import { setDecoderNeeded, videoNeedsPriority } from './activity.ts'
import {
  createFollower,
  followAudio,
  restartFollower,
  writeClock,
} from './clock.ts'
import { animatedEffect } from './compose/effect.ts'
import {
  createComposeFrame,
  type ImageLayer,
  type Layer,
  overlaySlot,
  type VideoLayer,
} from './compose/layers.ts'
import {
  createScenePlan,
  planOverlays,
  planScene,
  type PlannedOverlay,
} from './compose/scene.ts'
import { createMatteImages } from './cutout/effect.ts'
import { matteTimeUs } from './cutout/time.ts'
import { createImageCache } from './images.ts'
import type {
  Command,
  KeyedMedia,
  ResolvedSources,
  TimelineVersion,
  WorkerEvent,
} from './protocol.ts'
import { createRenderer, type Renderer } from './renderer.ts'
import { createPlan, type PlannedCut, planAt, planCuts } from './scheduling.ts'
import { createStreamPool } from './streams.ts'
import { createFontStore } from './text/fonts.ts'

declare const self: DedicatedWorkerGlobalScope
const CUT_LOOKAHEAD_US = 350_000
const MAX_RECOVERIES = 3
const SCHEMA_VERSION = 16 satisfies TimelineVersion

let clock: BigInt64Array
let transport: Int32Array
let decodePriority: Int32Array
let decodePrioritySet = false
let needsDecoder = false
let rate = 48_000
let canvas: OffscreenCanvas
let renderer: Renderer | undefined
let rendererFailed = false
let recoveries = 0
let disposed = false
let cuts: PlannedCut[] = []
let media: KeyedMedia[] = []
let segments: EngineSegment[] = []
let transitions: (EngineTransition | null)[] = []
let overlays: EngineOverlay[] = []
let plannedOverlays: PlannedOverlay[] = []
let overlayMedia: KeyedMedia[] = []
let matteMedia: (KeyedMedia | undefined)[] = []
let shownOverlays = new Uint8Array(0)
let timeline: EngineTimeline | undefined
let sources: ResolvedSources = {}
let durationUs = 0
let positionUs = 0
let requestId = 0
let awaiting = false
let settled = false
let dirty = false
let playing = false
let draining = false
let wantsPlay = false
let hold = 0
let reportFrames = false
let animation = 0
let drawnMainCount = -1
let drawnOverlayCount = -1
let drawnTimeUs = -1
let drawnCut = -2
let drawnFilters = -1
const drawn: (VideoFrame | ImageLayer | undefined)[] = []
const drawnMattes: (VideoFrame | undefined)[] = []
const fonts = createFontStore(self.fonts)
const systemFont = fonts.load({ texts: [], fonts: {} })
const follower = createFollower()
const plan = createPlan()
const scene = createScenePlan()
const composed = createComposeFrame()
const videoLayer = (): VideoLayer => ({
  kind: 'video',
  frame: undefined,
  aspect: 1,
  rotation: 0,
})
const mainVideo = [videoLayer(), videoLayer()]
const overlayVideo: VideoLayer[] = []

const send = (event: WorkerEvent) => self.postMessage(event, [])
const report = (error: unknown) =>
  send({
    type: 'error',
    message: error instanceof Error ? error.message : String(error),
  })
const schedule = () => {
  if (
    !animation &&
    !disposed &&
    (playing || draining || (wantsPlay && durationUs > 0) || awaiting || dirty)
  )
    animation = self.requestAnimationFrame(tick)
}
const invalidate = (error: unknown) => {
  dirty = true
  report(error)
}
const pool = createStreamPool(schedule, invalidate)
const images = createImageCache(schedule, invalidate)
const matteImages = createMatteImages(schedule, invalidate)
const loadFonts = (next: EngineTimeline) =>
  void fonts
    .load(next, (uri) => sources[uri]?.media)
    .then((added) => {
      if (!added || disposed) return
      renderer?.refreshFonts()
      dirty = true
      schedule()
    })
const configure = (target: Renderer) => {
  if (!timeline) return
  loadFonts(timeline)
  void target.configure(
    timeline,
    (uri) => sources[uri] ?? { key: uri, media: uri },
    () => {
      dirty = true
      schedule()
    }
  )
}
const toUs = (frame: number) => Math.round((frame / rate) * 1_000_000)
const clamp = (timeUs: number) => Math.min(durationUs, Math.max(0, timeUs))
const release = () => {
  awaiting = false
  settled = !playing
  Atomics.compareExchange(transport, VIDEO_HOLD, hold, 0)
}

const tick = (now: number) => {
  animation = 0
  advance(now)
  writeClock(clock, positionUs)
  render()
  schedule()
}

const advance = (now: number) => {
  const pendingHold = Atomics.load(transport, VIDEO_HOLD)
  if (pendingHold && pendingHold !== hold) return
  const playToken = Atomics.load(transport, PLAYING)
  const shouldPlay = playToken !== 0 && durationUs > 0
  const frame = transportFrame(transport)
  const atEnd = frame >= Math.round((durationUs * rate) / 1_000_000)
  const renderedUs = atEnd ? durationUs : toUs(frame)
  const epoch = Atomics.load(transport, EPOCH)
  if (shouldPlay !== playing) {
    playing = shouldPlay
    settled = false
    draining = !playing && follower.locked && follower.epoch === epoch
    if (playing)
      restartFollower(
        follower,
        epoch,
        positionUs,
        Math.min(positionUs, renderedUs)
      )
  }
  if (!playing && !draining) return
  if (epoch !== follower.epoch)
    restartFollower(follower, epoch, renderedUs, renderedUs)
  positionUs = clamp(
    followAudio(
      follower,
      renderedUs,
      Atomics.load(transport, LATENCY_US),
      now,
      draining || atEnd
    )
  )
  if (draining && positionUs >= renderedUs) {
    draining = false
    awaiting = true
  }
  if (!playing) return
  if (positionUs < durationUs) return
  playing =
    Atomics.compareExchange(transport, PLAYING, playToken, 0) !== playToken
  wantsPlay = false
  if (!playing) awaiting = true
}

const render = () => {
  if (rendererFailed) {
    setDecoderPriority(false)
    dirty = false
    if (awaiting) release()
    return
  }
  const timeUs = Math.max(0, Math.min(positionUs, durationUs - 1))
  needsDecoder = false
  const exact =
    !playing || (awaiting && Atomics.load(transport, VIDEO_HOLD) !== 0)
  planAt(plan, cuts, timeUs, CUT_LOOKAHEAD_US)
  planScene(scene, cuts, transitions, plannedOverlays, timeUs)
  pool.beginTick(!exact)
  images.beginTick()
  let ready = true
  let animated = scene.transition !== null
  composed.timeUs = timeUs
  composed.mainCount = scene.mainCount
  composed.transition = scene.transition
  composed.progress = scene.progress
  for (let slot = 0; slot < scene.mainCount; slot++) {
    const index = scene.main[slot]!
    const layer = composed.main[slot]!
    const picture = acquire(
      media[index]!,
      cuts[index]!.kind,
      scene.mainSourceUs[slot]!,
      cuts[index]!.inUs,
      mainVideo[slot]!,
      exact &&
        (awaiting || (index !== drawnCut && slot === scene.mainCount - 1))
    )
    ready &&= picture !== undefined
    layer.picture = picture ?? undefined
    layer.segment = segments[index]!
    animated ||=
      layer.segment.keyframes.length > 0 || animatedEffect(layer.segment.effect)
  }
  for (let slot = scene.mainCount; slot < mainVideo.length; slot++) {
    mainVideo[slot]!.frame = undefined
    composed.main[slot]!.picture = undefined
  }
  const previousOverlayCount = composed.overlayCount
  composed.overlayCount = scene.overlayCount
  for (let slot = 0; slot < scene.overlayCount; slot++) {
    const index = scene.overlays[slot]!
    const layer = overlaySlot(composed, slot)
    const precise = exact && (awaiting || shownOverlays[index] === 0)
    const picture = acquire(
      overlayMedia[index]!,
      overlays[index]!.kind,
      scene.overlaySourceUs[slot]!,
      overlays[index]!.inUs,
      overlayVideo[slot]!,
      precise
    )
    const matte = acquireMatte(index, timeUs, precise)
    ready &&= picture !== undefined && matte !== undefined
    layer.picture = picture ?? undefined
    layer.overlay = overlays[index]
    layer.matte = matte ?? undefined
    animated ||= overlays[index]!.keyframes.length > 0
  }
  for (let slot = scene.overlayCount; slot < previousOverlayCount; slot++) {
    overlayVideo[slot]!.frame = undefined
    composed.overlays[slot]!.picture = undefined
    composed.overlays[slot]!.matte = undefined
  }
  prefetch(timeUs)
  pool.endTick()
  images.endTick()
  setDecoderPriority(needsDecoder)
  if (!ready || !renderer) return
  const filterRevision = renderer.selectFilters(timeUs)
  const textChanged = renderer.prepareTexts(timeUs)
  const missing = renderer.takeMissingFonts()
  if (missing?.length) send({ type: 'fonts', missing })
  if (
    !awaiting &&
    !dirty &&
    !textChanged &&
    filterRevision === drawnFilters &&
    unchanged(animated ? timeUs : drawnTimeUs)
  )
    return
  const started = reportFrames ? performance.now() : 0
  try {
    renderer.draw(composed)
  } catch (error) {
    // A GPU that fails at draw never recovers (software adapters cannot take
    // video textures): stop the render loop instead of dying unreported.
    rendererFailed = true
    invalidate(error)
    if (awaiting) release()
    return
  }
  if (reportFrames) {
    const shown = composed.main[scene.mainCount - 1]?.picture
    send({
      type: 'frame',
      frame: {
        requestId,
        timeUs,
        clipIndex: plan.index,
        sourceTimeUs:
          scene.mainCount > 0 && shown?.kind === 'video'
            ? shown.frame!.timestamp
            : null,
        renderMs: performance.now() - started,
        submittedAtMs: performance.timeOrigin + performance.now(),
      },
    })
  }
  remember(timeUs)
  drawnFilters = filterRevision
  dirty = false
  if (awaiting) release()
}

const setDecoderPriority = (behind: boolean) => {
  if (behind === decodePrioritySet) return
  decodePrioritySet = behind
  setDecoderNeeded(decodePriority, behind)
}

const acquire = (
  source: KeyedMedia,
  kind: EngineSegment['kind'],
  sourceUs: number,
  inUs: number,
  target: VideoLayer,
  precise: boolean
): Layer | null | undefined => {
  if (kind === 'image') return images.get(source)
  const stream = pool.acquire(source, sourceUs)
  if (!stream) return null
  const decoded = stream.frameAt(sourceUs, precise, inUs)
  needsDecoder ||= videoNeedsPriority(decoded, sourceUs, stream.weight)
  if (!decoded) return undefined
  target.frame = decoded
  target.aspect = stream.aspect
  target.rotation = stream.rotation
  return target
}

const acquireMatte = (
  index: number,
  timeUs: number,
  precise: boolean
): VideoFrame | null | undefined => {
  const cutout = overlays[index]!.cutout
  const source = matteMedia[index]
  if (!cutout || !source) return null
  if (cutout.kind === 'image') return matteImages.get(source)
  const matteUs = matteTimeUs(overlays[index]!, cutout, timeUs) ?? 0
  const stream = pool.acquire(source, matteUs)
  if (!stream) return null
  const decoded = stream.frameAt(matteUs, precise, cutout.offsetUs)
  needsDecoder ||= videoNeedsPriority(decoded, matteUs, stream.weight)
  return decoded
}

const prefetch = (timeUs: number) => {
  const next = cuts[plan.next]
  if (next?.kind === 'video') pool.acquire(media[plan.next]!, next.inUs, true)
  if (next?.kind === 'image') images.get(media[plan.next]!)
  for (let index = 0; index < plannedOverlays.length; index++) {
    const waitUs = plannedOverlays[index]!.startUs - timeUs
    if (waitUs <= 0 || waitUs > CUT_LOOKAHEAD_US) continue
    if (overlays[index]!.kind === 'image') images.get(overlayMedia[index]!)
    else pool.acquire(overlayMedia[index]!, plannedOverlays[index]!.inUs, true)
    const cutout = overlays[index]!.cutout
    const matte = matteMedia[index]
    if (cutout?.kind === 'video' && matte)
      pool.acquire(matte, cutout.offsetUs, true)
  }
}

const content = (picture: Layer | undefined) =>
  picture?.kind === 'video' ? picture.frame : picture

const unchanged = (timeUs: number) => {
  if (timeUs !== drawnTimeUs || plan.index !== drawnCut) return false
  if (
    drawnMainCount !== composed.mainCount ||
    drawnOverlayCount !== composed.overlayCount
  )
    return false
  for (let slot = 0; slot < composed.mainCount; slot++)
    if (drawn[slot] !== content(composed.main[slot]!.picture)) return false
  for (let slot = 0; slot < composed.overlayCount; slot++)
    if (
      shownOverlays[scene.overlays[slot]!] === 0 ||
      drawn[composed.mainCount + slot] !==
        content(composed.overlays[slot]!.picture) ||
      drawnMattes[slot] !== composed.overlays[slot]!.matte
    )
      return false
  return true
}

const remember = (timeUs: number) => {
  drawnTimeUs = timeUs
  drawnCut = plan.index
  const previousCount = drawnMainCount + drawnOverlayCount
  drawnMainCount = composed.mainCount
  drawnOverlayCount = composed.overlayCount
  drawn.fill(undefined, drawnMainCount + drawnOverlayCount, previousCount)
  for (let slot = 0; slot < composed.mainCount; slot++)
    drawn[slot] = content(composed.main[slot]!.picture)
  for (let slot = 0; slot < composed.overlayCount; slot++) {
    drawn[composed.mainCount + slot] = content(composed.overlays[slot]!.picture)
    drawnMattes[slot] = composed.overlays[slot]!.matte
  }
  shownOverlays.fill(0)
  for (let slot = 0; slot < scene.overlayCount; slot++)
    shownOverlays[scene.overlays[slot]!] = 1
}

const start = async () => {
  try {
    const created = await createRenderer(canvas)
    if (disposed) {
      created.dispose()
      return
    }
    renderer = created
    configure(created)
    images.attach(created)
    dirty = true
    schedule()
    void systemFont.then(() => {
      if (disposed || renderer !== created) return
      created.setTextFonts(fonts)
      dirty = true
      schedule()
    })
    void created.lost.then((info) => {
      if (disposed || renderer !== created) return
      renderer = undefined
      images.attach(undefined)
      created.dispose()
      pool.clear()
      matteImages.clear()
      drawn.fill(undefined)
      drawnMattes.fill(undefined)
      mainVideo.forEach((layer) => {
        layer.frame = undefined
      })
      overlayVideo.forEach((layer) => {
        layer.frame = undefined
      })
      awaiting = true
      if (++recoveries > MAX_RECOVERIES) {
        rendererFailed = true
        report(info.message || 'The GPU device was lost')
        schedule()
        return
      }
      void start()
    })
  } catch (error) {
    rendererFailed = true
    report(error)
    schedule()
  }
}

const command = (message: Exclude<Command, { type: 'init' }>) => {
  switch (message.type) {
    case 'timeline': {
      if (message.timeline.schemaVersion !== SCHEMA_VERSION) {
        report('Unsupported engine timeline version')
        return
      }
      timeline = message.timeline
      sources = message.sources
      cuts = planCuts(timeline.segments)
      const keyed = (uri: string) =>
        message.sources[uri] ?? { key: uri, media: uri }
      media = cuts.map((cut) => keyed(cut.uri))
      segments = timeline.segments
      transitions = segments.map((segment) => segment.transition)
      overlays = timeline.overlays
      plannedOverlays = planOverlays(overlays)
      overlayMedia = overlays.map((overlay) => keyed(overlay.uri))
      matteMedia = overlays.map((overlay) =>
        overlay.cutout ? keyed(overlay.cutout.uri) : undefined
      )
      shownOverlays = new Uint8Array(overlays.length)
      composed.overlayCount = 0
      composed.overlays.length = overlays.length
      overlayVideo.length = overlays.length
      drawn.length = 2 + overlays.length
      drawn.fill(undefined)
      drawnMattes.length = overlays.length
      drawnMattes.fill(undefined)
      scene.overlays.length = overlays.length
      scene.overlaySourceUs.length = overlays.length
      for (let slot = 0; slot < overlays.length; slot++) {
        overlaySlot(composed, slot).picture = undefined
        composed.overlays[slot]!.matte = undefined
        const video = (overlayVideo[slot] ??= videoLayer())
        video.frame = undefined
      }
      durationUs = timeline.durationUs
      if (renderer) configure(renderer)
      const used = new Set(
        [...media, ...overlayMedia, ...matteMedia].flatMap(
          (entry) => entry?.key ?? []
        )
      )
      pool.retain(used)
      images.retain(used)
      matteImages.retain(used)
      requestId = message.requestId
      if (!playing) positionUs = clamp(positionUs)
      awaiting = true
      dirty = true
      settled = false
      break
    }
    case 'seek':
      hold = message.hold
      draining = false
      requestId = message.requestId
      positionUs = clamp(message.timeUs)
      if (playing)
        restartFollower(
          follower,
          Atomics.load(transport, EPOCH),
          positionUs,
          positionUs
        )
      awaiting = true
      settled = false
      break
    case 'play':
      hold = message.hold
      wantsPlay = true
      if (settled && !playing && !draining) release()
      if (!settled || playing || draining) awaiting = true
      break
    case 'pause':
      wantsPlay = false
      break
    case 'frames':
      reportFrames = message.enabled
      break
    case 'resize':
      canvas.width = message.width
      canvas.height = message.height
      dirty = true
      break
    case 'stats':
      send({
        type: 'stats',
        id: message.id,
        stats: {
          ...pool.stats(),
          imageBytes: images.bytes,
          textBytes: renderer?.textBytes() ?? 0,
          canvasBytes: canvas.width * canvas.height * 4 * 3,
        },
      })
      return
    case 'dispose':
      disposed = true
      self.cancelAnimationFrame(animation)
      pool.clear()
      images.attach(undefined)
      matteImages.clear()
      renderer?.dispose()
      Atomics.store(transport, VIDEO_HOLD, 0)
      send({ type: 'disposed' })
      self.close()
      return
  }
  schedule()
}

self.addEventListener('message', (event: MessageEvent<Command>) => {
  const message = event.data
  if (message.type !== 'init') {
    command(message)
    return
  }
  clock = new BigInt64Array(message.clock)
  transport = new Int32Array(message.transport)
  decodePriority = new Int32Array(message.decodePriority)
  rate = message.rate
  canvas = message.canvas
  void start()
})
