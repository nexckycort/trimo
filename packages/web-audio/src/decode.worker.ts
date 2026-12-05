import { openSpan } from './decode.ts'
import { createRing, READ, writeRing } from './ring.ts'
import { BLOCK_FRAMES } from './stretch.ts'
import {
  PCM_CAPACITY,
  transportFrame,
  type DecodeCommand,
  type RenderCommand,
} from './transport.ts'

declare const self: DedicatedWorkerGlobalScope

let connection: Extract<DecodeCommand, { kind: 'connect' }> | undefined
let stop: (() => void) | undefined

self.addEventListener('message', (event: MessageEvent<DecodeCommand>) => {
  if (event.data.kind === 'connect') {
    connection = event.data
    return
  }
  stop?.()
  if (connection) stop = refill(connection, event.data)
})

function refill(
  link: Extract<DecodeCommand, { kind: 'connect' }>,
  run: Extract<DecodeCommand, { kind: 'run' }>
) {
  const controller = new AbortController()
  const send = (message: RenderCommand) => link.port.postMessage(message, [])
  const currentFrame = () => Math.max(run.frame, transportFrame(link.state))
  const upcoming = run.spans
    .map((span, index) => ({ span, index }))
    .filter(({ span }) => span.end > run.frame)
  const active = new Set<() => void>()
  let cursor = 0

  send(run)
  const pump = () => {
    const ahead = currentFrame() + link.rate
    while (
      cursor < upcoming.length &&
      (upcoming[cursor]?.span.start ?? Infinity) <= ahead
    ) {
      const entry = upcoming[cursor++]
      if (entry && entry.span.end > currentFrame()) open(entry)
    }
    for (const fill of active) fill()
  }

  function open(entry: (typeof upcoming)[number]) {
    const first = Math.max(entry.span.start, currentFrame())
    const ring = createRing(PCM_CAPACITY, first)
    const silent = () =>
      send({ kind: 'silent', epoch: run.epoch, index: entry.index })
    const fail = (error: unknown) => {
      if (controller.signal.aborted) return
      silent()
      self.postMessage(
        { epoch: run.epoch, uri: entry.span.uri, message: String(error) },
        []
      )
    }
    send({ kind: 'ring', epoch: run.epoch, index: entry.index, ring })

    void openSpan(entry.span, first, link.rate, controller.signal)
      .then((decoder) => {
        if (controller.signal.aborted) return
        if (!decoder) {
          silent()
          return
        }
        let position = first
        let pending = false
        const fill = () => {
          if (pending) return
          if (position >= entry.span.end || currentFrame() >= entry.span.end) {
            decoder.close()
            active.delete(fill)
            return
          }
          const space = Atomics.load(ring.state, READ) + PCM_CAPACITY - position
          const count = Math.min(BLOCK_FRAMES, entry.span.end - position)
          if (space < count) return
          pending = true
          void decoder
            .read(position, count)
            .then((pcm) => {
              if (controller.signal.aborted) return
              writeRing(ring, position, pcm.left, pcm.right)
              position += count
              pending = false
            })
            .catch((error: unknown) => {
              decoder.close()
              active.delete(fill)
              fail(error)
            })
        }
        active.add(fill)
        fill()
      })
      .catch(fail)
  }

  pump()
  const interval = setInterval(pump, 5)
  return () => {
    clearInterval(interval)
    controller.abort()
    active.clear()
  }
}
