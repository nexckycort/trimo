import type { EngineTimeline } from '@trimo/core'
import {
  EPOCH,
  LATENCY_US,
  PLAYING,
  transportFrame,
  VIDEO_HOLD,
} from '@trimo/web-audio/transport'
import {
  createFollower,
  followAudio,
  restartFollower,
  writeClock,
} from './clock.ts'
import type { FrameStream } from './decode.ts'
import { createImageCache } from './images.ts'
import type {
  Command,
  KeyedMedia,
  ResolvedSources,
  TimelineVersion,
  WorkerEvent,
} from './protocol.ts'
import {
  createRenderer,
  type ImageLayer,
  type Layer,
  type Renderer,
  type VideoLayer,
} from './renderer.ts'
import { createPlan, type PlannedCut, planAt, planCuts } from './scheduling.ts'
import { createStreamPool } from './streams.ts'

declare const self: DedicatedWorkerGlobalScope
const CUT_LOOKAHEAD_US = 350_000
const MAX_RECOVERIES = 3
const SCHEMA_VERSION = 4 satisfies TimelineVersion

let clock: Int32Array
let transport: Int32Array
let rate = 48_000
let canvas: OffscreenCanvas
let renderer: Renderer | undefined
let rendererFailed = false
let recoveries = 0
let disposed = false
let cuts: PlannedCut[] = []
let media: KeyedMedia[] = []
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
let drawn: VideoFrame | ImageLayer | null = null
let drawnCut = -2
let drawnFilters = -1
const follower = createFollower()
const plan = createPlan()
const videoLayer: VideoLayer = {
  kind: 'video',
  frame: undefined,
  aspect: 1,
  rotation: 0,
}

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
const configure = (target: Renderer) => {
  if (!timeline) return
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
}

const render = () => {
  if (rendererFailed) {
    dirty = false
    if (awaiting) release()
    return
  }
  const timeUs = Math.max(0, Math.min(positionUs, durationUs - 1))
  planAt(plan, cuts, timeUs, CUT_LOOKAHEAD_US)
  pool.beginTick()
  const cut = cuts[plan.index]
  const next = cuts[plan.next]
  let layer: Layer | undefined
  let ready = true
  let active: FrameStream | undefined
  if (cut?.kind === 'video') {
    active = pool.acquire(media[plan.index]!, plan.sourceUs)
    const frame = active?.frameAt(
      plan.sourceUs,
      awaiting || plan.index !== drawnCut
    )
    ready = !active || frame !== undefined
    if (active && frame) {
      videoLayer.frame = frame
      videoLayer.aspect = active.aspect
      videoLayer.rotation = active.rotation
      layer = videoLayer
    }
  }
  if (cut?.kind === 'image') {
    const image = images.get(media[plan.index]!)
    ready = image !== undefined
    layer = image ?? undefined
  }
  if (next?.kind === 'video') pool.acquire(media[plan.next]!, next.inUs, active)
  if (next?.kind === 'image') images.get(media[plan.next]!)
  const item = timeline?.segments[plan.index]
  if (!ready || !renderer) return
  const filterRevision = renderer.selectFilters(timeUs)
  const content = layer?.kind === 'video' ? layer.frame! : (layer ?? null)
  if (
    !awaiting &&
    !dirty &&
    plan.index === drawnCut &&
    content === drawn &&
    filterRevision === drawnFilters
  )
    return
  const started = reportFrames ? performance.now() : 0
  renderer.draw(layer, item, timeUs)
  if (reportFrames)
    send({
      type: 'frame',
      frame: {
        requestId,
        timeUs,
        clipIndex: plan.index,
        sourceTimeUs: layer?.kind === 'video' ? layer.frame!.timestamp : null,
        renderMs: performance.now() - started,
        submittedAtMs: performance.timeOrigin + performance.now(),
      },
    })
  drawn = content
  drawnCut = plan.index
  drawnFilters = filterRevision
  dirty = false
  if (awaiting) release()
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
    void created.lost.then((info) => {
      if (disposed || renderer !== created) return
      renderer = undefined
      images.attach(undefined)
      created.dispose()
      pool.clear()
      drawn = null
      videoLayer.frame = undefined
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
      media = cuts.map(
        (cut) => message.sources[cut.uri] ?? { key: cut.uri, media: cut.uri }
      )
      durationUs = timeline.durationUs
      if (renderer) configure(renderer)
      const used = new Set(media.map((entry) => entry.key))
      pool.retain(used)
      images.retain(used)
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
          canvasBytes: canvas.width * canvas.height * 4 * 3,
        },
      })
      return
    case 'dispose':
      disposed = true
      self.cancelAnimationFrame(animation)
      pool.clear()
      images.attach(undefined)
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
  clock = new Int32Array(message.clock)
  transport = new Int32Array(message.transport)
  rate = message.rate
  canvas = message.canvas
  void start()
})
