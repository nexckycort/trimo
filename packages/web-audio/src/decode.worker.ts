import { openSpan } from './decode.ts'
import { createRing, READ, writeRing, type PcmRing } from './ring.ts'
import type { AudioSpan } from './schedule.ts'
import { BLOCK_FRAMES } from './stretch.ts'
import {
  APPLIED_UPDATE,
  EPOCH,
  PCM_CAPACITY,
  transportFrame,
  type AudioSources,
  type DecodeCommand,
  type RenderCommand,
} from './transport.ts'

declare const self: DedicatedWorkerGlobalScope

type Link = Extract<DecodeCommand, { kind: 'connect' }>
type Lane = {
  id: number
  span: AudioSpan
  abort: AbortController
  ring: PcmRing | undefined
  decoder: Awaited<ReturnType<typeof openSpan>> | undefined
  position: number
  pending: boolean
  retireAfter: number
  decodeEnd: number
  finished: boolean
}

let link: Link | undefined
let epoch = -1
let runFrame = 0
let revision = 0
let lanes: Lane[] = []
let sources: AudioSources = {}

const send = (message: RenderCommand) => link?.port.postMessage(message, [])
const currentFrame = (state: Int32Array) =>
  Math.max(runFrame, transportFrame(state))

const lane = (id: number, span: AudioSpan): Lane => ({
  id,
  span,
  abort: new AbortController(),
  ring: undefined,
  decoder: undefined,
  position: 0,
  pending: false,
  retireAfter: 0,
  decodeEnd: span.end,
  finished: false,
})

const close = (entry: Lane) => {
  entry.abort.abort()
  entry.decoder?.close()
  entry.decoder = undefined
}

self.addEventListener('message', (event: MessageEvent<DecodeCommand>) => {
  const message = event.data
  if (message.kind === 'connect') {
    link = message
    setInterval(pump, 5)
    return
  }
  if (!link || message.epoch !== Atomics.load(link.state, EPOCH)) return
  sources = message.sources
  if (message.kind === 'run') {
    lanes.forEach(close)
    epoch = message.epoch
    runFrame = message.frame
    lanes = message.spans.map((span, index) =>
      lane(message.lanes[index] ?? -1, span)
    )
    send({
      kind: 'run',
      epoch,
      frame: runFrame,
      duration: message.duration,
      spans: message.spans,
      lanes: message.lanes,
    })
    pump()
    return
  }
  if (message.epoch !== epoch) return
  revision++
  const previous = new Map(lanes.map((entry) => [entry.id, entry]))
  lanes = message.spans.map((span, index) => {
    const id = message.lanes[index] ?? -1
    const kept = previous.get(id)
    if (!kept) return lane(id, span)
    previous.delete(id)
    if (kept.finished) return lane(id, span)
    kept.span = span
    kept.decodeEnd = Math.max(kept.decodeEnd, span.end)
    return kept
  })
  previous.forEach((entry) => {
    entry.retireAfter ||= revision
    lanes.push(entry)
  })
  send({
    kind: 'update',
    epoch,
    duration: message.duration,
    spans: message.spans,
    lanes: message.lanes,
    revision,
  })
  pump()
})

function pump() {
  const connection = link
  if (!connection || epoch !== Atomics.load(connection.state, EPOCH)) return
  const applied = Atomics.load(connection.state, APPLIED_UPDATE)
  const frame = currentFrame(connection.state)
  for (let index = lanes.length - 1; index >= 0; index--) {
    const entry = lanes[index]!
    if (entry.retireAfter && applied >= entry.retireAfter) {
      close(entry)
      lanes.splice(index, 1)
      continue
    }
    if (entry.abort.signal.aborted) continue
    if (applied === revision) entry.decodeEnd = entry.span.end
    if (frame >= entry.decodeEnd) {
      if (entry.ring) {
        close(entry)
        entry.ring = undefined
        entry.finished = true
        send({ kind: 'ring', epoch, lane: entry.id, ring: undefined })
      }
      continue
    }
    if (entry.ring) {
      fill(entry)
      continue
    }
    if (entry.span.start <= frame + connection.rate) open(connection, entry)
  }
}

function open(connection: Link, entry: Lane) {
  const first = Math.max(entry.span.start, currentFrame(connection.state))
  const ring = createRing(PCM_CAPACITY, first)
  const signal = entry.abort.signal
  const runEpoch = epoch
  entry.ring = ring
  entry.position = first
  const silent = () => send({ kind: 'silent', epoch: runEpoch, lane: entry.id })
  send({ kind: 'ring', epoch: runEpoch, lane: entry.id, ring })
  const uri = entry.span.uri
  void openSpan(entry.span, first, connection.rate, signal, sources[uri] ?? uri)
    .then((decoder) => {
      if (signal.aborted) {
        decoder?.close()
        return
      }
      if (!decoder) {
        silent()
        return
      }
      entry.decoder = decoder
      fill(entry)
    })
    .catch((error: unknown) => {
      if (signal.aborted) return
      close(entry)
      silent()
      self.postMessage({ epoch: runEpoch, uri, message: String(error) }, [])
    })
}

function fill(entry: Lane) {
  const decoder = entry.decoder
  const ring = entry.ring
  if (!decoder || !ring || entry.pending) return
  if (entry.position >= entry.decodeEnd) return
  const space = Atomics.load(ring.state, READ) + PCM_CAPACITY - entry.position
  const count = Math.min(BLOCK_FRAMES, entry.decodeEnd - entry.position)
  if (space < count) return
  entry.pending = true
  const signal = entry.abort.signal
  void decoder
    .read(entry.position, count)
    .then((pcm) => {
      if (signal.aborted) return
      writeRing(ring, entry.position, pcm.left, pcm.right)
      entry.position += count
      entry.pending = false
    })
    .catch((error: unknown) => {
      if (signal.aborted) return
      close(entry)
      send({ kind: 'silent', epoch, lane: entry.id })
      self.postMessage(
        { epoch, uri: entry.span.uri, message: String(error) },
        []
      )
    })
}
