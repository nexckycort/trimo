import { type EngineTimeline, unrolled } from '@trimo/core'
import { createAudioEngine, type AudioProbe } from '@trimo/web-audio'
import {
  createTransport,
  PLAYING,
  VIDEO_HOLD,
} from '@trimo/web-audio/transport'
import {
  createDecodePriority,
  createSeekClock,
  epochMs,
  setPreviewVisible,
} from './activity.ts'
import { createClock, readClock } from './clock.ts'
import type {
  Command,
  EngineStats,
  FrameEvent,
  MediaRef,
  PreviewSources,
  WorkerEvent,
} from './protocol.ts'
import { watchPreview } from './proxy.ts'
import { resolveSources } from './sources.ts'

export type {
  EngineStats,
  FrameEvent,
  MediaRef,
  PreviewSource,
  PreviewSources,
} from './protocol.ts'
export { createProxy } from './proxy.ts'
export { createReversedMedia } from './reverse/index.ts'
export {
  createAudioVisualizer,
  type AudioVisualizerOptions,
} from './visualizer/index.ts'
export { visualizerKey, type VisualizerStyle } from './visualizer/style.ts'
export { registerHevc } from './hevc.ts'
export { createCutoutMatte, type CutoutMatteOptions } from './cutout/index.ts'
export { isNoPersonError } from './cutout/problems.ts'
export type { MediaJobOptions } from './derived/job.ts'
export {
  exportVideo,
  releaseExport,
  type ExportFormat,
  type ExportSources,
} from './export/index.ts'
export { createMediaWorker, type MediaWorker } from './media/index.ts'
export { analyzeMotion, type MotionAnalysisOptions } from './motion/index.ts'
export {
  THUMBNAIL_WIDTH,
  type MediaReply,
  type MediaRequest,
  type MediaSource,
  type MediaSources,
  type ThumbnailRequest,
  type Waveform,
} from './media/protocol.ts'

const AUDIO_RATE = 48_000
const DISPOSE_TIMEOUT_MS = 1_000

const within = (work: Promise<unknown>) => {
  let timer: ReturnType<typeof setTimeout> | undefined
  const deadline = new Promise((resolve) => {
    timer = setTimeout(resolve, DISPOSE_TIMEOUT_MS)
  })
  return Promise.race([work, deadline]).finally(() => clearTimeout(timer))
}

type AudioEngine = Awaited<ReturnType<typeof createAudioEngine>>

export type EngineOptions = {
  audioProbe?: AudioProbe
  onAudio?: (audio: { context: AudioContext; transport: Int32Array }) => void
}

export const createEngine = (
  canvas: HTMLCanvasElement,
  options: EngineOptions = {}
) => {
  if (!crossOriginIsolated) throw new Error('The engine requires COOP and COEP')
  const time = createClock()
  const transport = createTransport()
  const seekedAt = createSeekClock()
  const decodePriority = createDecodePriority(!document.hidden)
  const unwatchPreview = watchPreview({ transport, seekedAt, decodePriority })
  const surface = canvas.transferControlToOffscreen()
  const worker = new Worker(new URL('./engine.worker.ts', import.meta.url), {
    type: 'module',
  })
  const send = (command: Command) => worker.postMessage(command, [])
  worker.postMessage(
    {
      type: 'init',
      canvas: surface,
      clock: time.buffer,
      transport: transport.buffer,
      decodePriority: decodePriority.buffer,
      rate: AUDIO_RATE,
    } satisfies Command,
    [surface]
  )
  const visibilityChanged = () =>
    setPreviewVisible(decodePriority, !document.hidden)
  document.addEventListener('visibilitychange', visibilityChanged)

  const frameListeners = new Set<(frame: FrameEvent) => void>()
  const timeListeners = new Set<(timeUs: number) => void>()
  const errorListeners = new Set<(error: Error) => void>()
  const fontListeners = new Set<(missing: readonly string[]) => void>()
  const statsRequests = new Map<
    number,
    { resolve: (stats: EngineStats) => void; reject: (error: Error) => void }
  >()
  const queued: ((engine: AudioEngine) => void)[] = []
  const blobKeys = new WeakMap<Blob, string>()
  let audio: AudioEngine | undefined
  let requestId = 0
  let statsId = 0
  let keyCount = 0
  let animation = 0
  let lastTime = -1
  let lastReadUs = 0
  let durationUs = 0
  let holdToken = 0
  let disposing: Promise<void> | undefined

  const reportError = (error: unknown) => {
    const failure = error instanceof Error ? error : new Error(String(error))
    errorListeners.forEach((listener) => listener(failure))
  }
  const withAudio = (action: (engine: AudioEngine) => void) => {
    if (audio) {
      action(audio)
      return
    }
    queued.push(action)
  }
  const audioReady = createAudioEngine({
    state: transport,
    sampleRate: AUDIO_RATE,
    ...(options.audioProbe && { probe: options.audioProbe }),
    onDecodeError: (error) => reportError(`${error.uri}: ${error.message}`),
  })
    .then(async (engine) => {
      if (disposing) {
        await engine.dispose()
        return
      }
      audio = engine
      options.onAudio?.({ context: engine.context, transport })
      queued.splice(0).forEach((action) => action(engine))
    })
    .catch((error: unknown) => {
      if (!disposing) {
        Atomics.store(transport, PLAYING, 0)
        send({ type: 'pause' })
        reportError(error)
      }
    })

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
  const keyed = (media: MediaRef) => {
    if (typeof media === 'string') return { key: media, media }
    const key = blobKeys.get(media) ?? `blob:${++keyCount}`
    blobKeys.set(media, key)
    return { key, media }
  }
  const holdVideo = () => {
    holdToken = (holdToken % 0x7fff_ffff) + 1
    Atomics.store(transport, VIDEO_HOLD, holdToken)
    return holdToken
  }
  const seekTo = (timeUs: number) => {
    seekedAt[0] = epochMs()
    const hold = holdVideo()
    withAudio((engine) => {
      const playing = Atomics.load(transport, PLAYING)
      if (playing) Atomics.compareExchange(transport, PLAYING, playing, hold)
      engine.seek(timeUs)
    })
    send({ type: 'seek', timeUs, requestId: ++requestId, hold })
    return requestId
  }
  worker.addEventListener('message', (event: MessageEvent<WorkerEvent>) => {
    const message = event.data
    if (message.type === 'error') reportError(message.message)
    if (message.type === 'fonts')
      fontListeners.forEach((listener) => listener(message.missing))
    if (message.type === 'frame' && message.frame.requestId === requestId)
      frameListeners.forEach((listener) => listener(message.frame))
    if (message.type === 'stats') {
      statsRequests.get(message.id)?.resolve(message.stats)
      statsRequests.delete(message.id)
    }
  })
  const rejectStats = (error: Error) => {
    statsRequests.forEach((request) => request.reject(error))
    statsRequests.clear()
  }
  worker.addEventListener('error', (event) => {
    rejectStats(new Error(event.message))
    reportError(event.message)
  })

  return {
    setTimeline(rolled: EngineTimeline, sources: PreviewSources = {}) {
      const timeline = unrolled(rolled)
      const resolved = resolveSources(timeline, sources, document.baseURI)
      durationUs = timeline.durationUs
      withAudio((engine) => engine.setTimeline(timeline, resolved.audio))
      send({
        type: 'timeline',
        timeline,
        sources: Object.fromEntries(
          Object.entries(resolved.video).map(([uri, media]) => [
            uri,
            keyed(media),
          ])
        ),
        requestId: ++requestId,
      })
      return requestId
    },
    play() {
      if (durationUs > 0 && readTime() >= durationUs) seekTo(0)
      const hold = holdVideo()
      withAudio((engine) => {
        engine.play(undefined, hold).catch(reportError)
      })
      send({ type: 'play', hold })
    },
    readSpectrum(target: Uint8Array<ArrayBuffer>) {
      if (audio) return audio.readSpectrum(target)
      target.fill(0)
      return false
    },
    setMuted(muted: boolean) {
      withAudio((engine) => engine.setMuted(muted))
    },
    pause() {
      Atomics.store(transport, PLAYING, 0)
      withAudio((engine) => engine.pause())
      send({ type: 'pause' })
    },
    seek(timeUs: number) {
      if (!Number.isFinite(timeUs))
        throw new RangeError('Seek time must be finite')
      return seekTo(Math.round(timeUs))
    },
    resize(width: number, height: number) {
      if (!Number.isInteger(width) || !Number.isInteger(height))
        throw new RangeError('Canvas size must be whole pixels')
      send({
        type: 'resize',
        width: Math.max(1, width),
        height: Math.max(1, height),
      })
    },
    clock: time,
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
    onMissingFonts(listener: (missing: readonly string[]) => void) {
      fontListeners.add(listener)
      return () => fontListeners.delete(listener)
    },
    stats() {
      if (disposing) return Promise.reject(new Error('The engine is disposed'))
      return new Promise<EngineStats>((resolve, reject) => {
        statsRequests.set(++statsId, { resolve, reject })
        send({ type: 'stats', id: statsId })
      })
    },
    dispose() {
      if (disposing) return disposing
      document.removeEventListener('visibilitychange', visibilityChanged)
      unwatchPreview()
      cancelAnimationFrame(animation)
      timeListeners.clear()
      frameListeners.clear()
      errorListeners.clear()
      fontListeners.clear()
      queued.length = 0
      rejectStats(new Error('The engine is disposed'))
      const closed = new Promise<void>((resolve) =>
        worker.addEventListener(
          'message',
          (event: MessageEvent<WorkerEvent>) => {
            if (event.data.type === 'disposed') resolve()
          }
        )
      )
      send({ type: 'dispose' })
      disposing = Promise.all([
        within(closed).then(() => worker.terminate()),
        within(audioReady.then(() => audio?.dispose())),
      ]).then(() => undefined)
      return disposing
    },
  }
}

export {
  createOfflineMix,
  BLOCK_FRAMES,
  framesAt,
} from '@trimo/web-audio/offline'
export { isStoredLut, lutUrisOf } from './look/sources.ts'
export { fontUrisOf, isStoredFont } from './text/stored.ts'
