import type { EngineTimeline } from '@trimo/core'
import { createClock, readClock } from './clock.ts'
import type {
  Command,
  FrameEvent,
  PreviewUris,
  WorkerEvent,
} from './protocol.ts'

export type { FrameEvent, PreviewUris } from './protocol.ts'
export { createProxy } from './proxy.ts'
export {
  exportVideo,
  releaseExport,
  type ExportFormat,
  type ExportSources,
} from './export/index.ts'

export const createEngine = (canvas: HTMLCanvasElement) => {
  if (!crossOriginIsolated)
    throw new Error('The video engine requires COOP and COEP')
  const time = createClock()
  const surface = canvas.transferControlToOffscreen()
  const worker = new Worker(new URL('./engine.worker.ts', import.meta.url), {
    type: 'module',
  })
  const send = (command: Command) => worker.postMessage(command, [])
  worker.postMessage(
    { type: 'init', canvas: surface, clock: time.buffer } satisfies Command,
    [surface]
  )

  const frameListeners = new Set<(frame: FrameEvent) => void>()
  const timeListeners = new Set<(timeUs: number) => void>()
  const errorListeners = new Set<(error: Error) => void>()
  let requestId = 0
  let animation = 0
  let lastTime = -1

  let lastReadUs = 0
  const readTime = () => {
    lastReadUs = readClock(time, lastReadUs)
    return lastReadUs
  }
  const sampleClock = () => {
    const timeUs = readTime()
    if (timeUs !== lastTime) {
      lastTime = timeUs
      timeListeners.forEach((listener) => listener(timeUs))
    }
    animation = timeListeners.size ? requestAnimationFrame(sampleClock) : 0
  }
  const reportError = (message: string) =>
    errorListeners.forEach((listener) => listener(new Error(message)))
  worker.addEventListener('message', (event: MessageEvent<WorkerEvent>) => {
    if (event.data.type === 'error') reportError(event.data.message)
    if (event.data.type === 'frame') {
      const frame = event.data.frame
      if (frame.requestId === requestId)
        frameListeners.forEach((listener) => listener(frame))
    }
  })
  worker.addEventListener('error', (event) => reportError(event.message))

  return {
    setTimeline(timeline: EngineTimeline, previewUris: PreviewUris = {}) {
      send({ type: 'timeline', timeline, previewUris, requestId: ++requestId })
      return requestId
    },
    play: () => send({ type: 'play' }),
    pause: () => send({ type: 'pause' }),
    seek(timeUs: number) {
      if (!Number.isFinite(timeUs))
        throw new RangeError('Seek time must be finite')
      send({ type: 'seek', timeUs: Math.round(timeUs), requestId: ++requestId })
      return requestId
    },
    readTime,
    onTime(listener: (timeUs: number) => void) {
      timeListeners.add(listener)
      if (!animation) animation = requestAnimationFrame(sampleClock)
      return () => {
        timeListeners.delete(listener)
        if (!timeListeners.size) {
          cancelAnimationFrame(animation)
          animation = 0
          lastTime = -1
        }
      }
    },
    onFrame(listener: (frame: FrameEvent) => void) {
      frameListeners.add(listener)
      if (frameListeners.size === 1) send({ type: 'frames', enabled: true })
      return () => {
        frameListeners.delete(listener)
        if (!frameListeners.size) send({ type: 'frames', enabled: false })
      }
    },
    onError(listener: (error: Error) => void) {
      errorListeners.add(listener)
      return () => errorListeners.delete(listener)
    },
    dispose() {
      cancelAnimationFrame(animation)
      timeListeners.clear()
      frameListeners.clear()
      errorListeners.clear()
      send({ type: 'dispose' })
    },
  }
}
