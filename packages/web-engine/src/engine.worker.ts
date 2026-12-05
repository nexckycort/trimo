import { writeClock } from './clock.ts'
import { FrameStream } from './decode.ts'
import type {
  Command,
  PreviewUris,
  TimelineVersion,
  WorkerEvent,
} from './protocol.ts'
import { createRenderer, type VideoLayer } from './renderer.ts'
import {
  cutIndexAt,
  type PlannedCut,
  planCuts,
  sourceTimeAt,
} from './scheduling.ts'

declare const self: DedicatedWorkerGlobalScope
const CUT_LOOKAHEAD_US = 350_000
const SCHEMA_VERSION = 4 satisfies TimelineVersion

let clock: Int32Array
let ready: Promise<Awaited<ReturnType<typeof createRenderer>>>
let renderer: Awaited<ReturnType<typeof createRenderer>>
let cuts: PlannedCut[] = []
let previewUris: PreviewUris = {}
let durationUs = 0
let positionUs = 0
let requestId = 0
let awaitingFrame = false
let playing = false
let anchorMs = 0
let anchorUs = 0
let animation = 0
let reportFrames = false
let renderedCut = -2
let renderedTimestamp: number | null = null
let active: FrameStream | undefined
const layer: VideoLayer = {
  kind: 'video',
  frame: undefined,
  aspect: 1,
  rotation: 0,
}
let activeIndex = -1
let warm: FrameStream | undefined
let warmIndex = -1

const send = (event: WorkerEvent) => self.postMessage(event, [])

const clearStreams = () => {
  active?.close()
  warm?.close()
  active = undefined
  warm = undefined
  activeIndex = -1
  warmIndex = -1
}

const fail = (error: unknown) => {
  playing = false
  awaitingFrame = false
  clearStreams()
  send({
    type: 'error',
    message: error instanceof Error ? error.message : String(error),
  })
}

const schedule = () => {
  if (!animation && (playing || awaitingFrame))
    animation = self.requestAnimationFrame(tick)
}

const open = (cut: PlannedCut, timeUs: number) =>
  new FrameStream(previewUris[cut.uri] ?? cut.uri, timeUs, schedule, fail)

const setPosition = (timeUs: number) => {
  positionUs = Math.min(durationUs, Math.max(0, timeUs))
  writeClock(clock, positionUs)
}

const tick = (now: number) => {
  animation = 0
  const atEnd = playing && now >= anchorMs + (durationUs - anchorUs) / 1000
  if (playing && !awaitingFrame)
    setPosition(anchorUs + Math.max(0, Math.round((now - anchorMs) * 1000)))
  const timeUs = Math.min(positionUs, Math.max(0, durationUs - 1))
  const index = cutIndexAt(cuts, timeUs)
  const cut = cuts[index]
  const sourceUs = cut ? sourceTimeAt(cut, timeUs) : 0
  if (index !== activeIndex) {
    active?.close()
    active =
      index === warmIndex
        ? warm
        : cut?.kind === 'video'
          ? open(cut, sourceUs)
          : undefined
    if (index === warmIndex) {
      warm = undefined
      warmIndex = -1
    }
    activeIndex = index
  }
  const next = cuts[index + 1]
  if (
    next?.kind === 'video' &&
    next.startUs - timeUs <= CUT_LOOKAHEAD_US &&
    index + 1 !== warmIndex
  ) {
    warm?.close()
    warmIndex = index + 1
    warm = open(next, next.inUs)
  }
  const frame = active?.frameAt(
    sourceUs,
    awaitingFrame || index !== renderedCut
  )
  if (frame || cut?.kind !== 'video') {
    const timestamp = frame?.timestamp ?? null
    if (
      awaitingFrame ||
      index !== renderedCut ||
      timestamp !== renderedTimestamp
    ) {
      const started = reportFrames ? performance.now() : 0
      layer.frame = frame
      layer.aspect = active?.aspect ?? 1
      layer.rotation = active?.rotation ?? 0
      renderer.draw(layer)
      if (reportFrames)
        send({
          type: 'frame',
          frame: {
            requestId,
            clipIndex: index,
            sourceTimeUs: timestamp,
            renderMs: performance.now() - started,
            submittedAtMs: performance.timeOrigin + performance.now(),
          },
        })
      renderedCut = index
      renderedTimestamp = timestamp
    }
    if (awaitingFrame) {
      awaitingFrame = false
      anchorMs = now
      anchorUs = positionUs
    }
  }
  if (atEnd && positionUs === durationUs) playing = false
  if (playing) schedule()
}

const command = (message: Exclude<Command, { type: 'init' }>) => {
  switch (message.type) {
    case 'timeline':
      if (message.timeline.schemaVersion !== SCHEMA_VERSION)
        throw new Error('Unsupported engine timeline version')
      clearStreams()
      cuts = planCuts(message.timeline.segments)
      durationUs = message.timeline.durationUs
      previewUris = message.previewUris
      renderer.configure(message.timeline)
      requestId = message.requestId
      setPosition(positionUs)
      awaitingFrame = true
      break
    case 'seek': {
      requestId = message.requestId
      setPosition(message.timeUs)
      const target = Math.min(positionUs, Math.max(0, durationUs - 1))
      const index = cutIndexAt(cuts, target)
      const cut = cuts[index]
      const stream =
        index === activeIndex ? active : index === warmIndex ? warm : undefined
      if (cut) stream?.seek(sourceTimeAt(cut, target))
      awaitingFrame = true
      break
    }
    case 'play':
      if (playing || durationUs === 0) return
      if (positionUs === durationUs) {
        setPosition(0)
        clearStreams()
        awaitingFrame = true
      }
      anchorMs = performance.now()
      anchorUs = positionUs
      playing = true
      break
    case 'pause':
      playing = false
      break
    case 'frames':
      reportFrames = message.enabled
      break
    case 'dispose':
      self.cancelAnimationFrame(animation)
      clearStreams()
      renderer.dispose()
      self.close()
      return
  }
  schedule()
}

self.addEventListener('message', (event: MessageEvent<Command>) => {
  const message = event.data
  if (message.type === 'init') {
    clock = new Int32Array(message.clock)
    ready = createRenderer(message.canvas).then((result) => {
      renderer = result
      void result.lost.then((info) => {
        if (info.reason !== 'destroyed') fail(info.message)
      })
      return result
    })
    void ready.catch(fail)
    return
  }
  if (message.type === 'dispose') {
    void ready.then(
      () => command(message),
      () => self.close()
    )
    return
  }
  void ready
    .then(
      () => command(message),
      () => undefined
    )
    .catch(fail)
})
