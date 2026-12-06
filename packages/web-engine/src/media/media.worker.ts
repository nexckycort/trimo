import {
  ALL_FORMATS,
  AudioSampleSink,
  BlobSource,
  CanvasSink,
  Input,
} from 'mediabunny'
import { addPeaks } from './peaks.ts'
import {
  type MediaCommand,
  type MediaReply,
  type MediaRequest,
  type MediaSource,
  PEAKS_PER_SECOND,
  THUMBNAIL_WIDTH,
} from './protocol.ts'

declare const self: DedicatedWorkerGlobalScope

type Job = { port: MessagePort; sourceUs: number }

type Visual =
  | { kind: 'video'; input: Input; sink: CanvasSink; firstSeconds: number }
  | { kind: 'image'; bitmap: ImageBitmap }
  | { kind: 'none' }

const NONE: Visual = { kind: 'none' }

const sources = new Map<string, MediaSource | null>()
const thumbnailJobs = new Map<string, Job[]>()
const waveformJobs = new Map<string, MessagePort[]>()
const visuals = new Map<string, { blob: Blob; open: Promise<Visual> }>()
const retired: Promise<Visual>[] = []
const state = { thumbnails: false, waveforms: false }

const reply = (
  port: MessagePort,
  message: MediaReply,
  transfer: Transferable[] = []
) => port.postMessage(message, transfer)

const queue = <T>(jobs: Map<string, T[]>, assetId: string, job: T) => {
  const known = jobs.get(assetId)
  if (known) known.push(job)
  else jobs.set(assetId, [job])
}

const nextReady = <T>(jobs: Map<string, T[]>) => {
  const assetId = [...jobs.keys()].find((id) => sources.get(id))
  if (assetId === undefined) return null
  const taken = jobs.get(assetId)!
  jobs.delete(assetId)
  return { assetId, source: sources.get(assetId)!, taken }
}

const takeUnavailable = <T>(jobs: Map<string, T[]>) =>
  [...jobs].flatMap(([assetId, taken]) => {
    if (sources.has(assetId)) return []
    jobs.delete(assetId)
    return taken.map((job) => ({ assetId, job }))
  })

const answerUnavailable = () => {
  takeUnavailable(thumbnailJobs).forEach(({ assetId, job }) =>
    reply(job.port, {
      type: 'thumbnail',
      assetId,
      sourceUs: job.sourceUs,
      bitmap: null,
    })
  )
  takeUnavailable(waveformJobs).forEach(({ assetId, job }) =>
    reply(job, { type: 'waveform', assetId, waveform: null })
  )
}

const pump = () => {
  if (!state.thumbnails) pumpThumbnails()
  if (!state.waveforms) pumpWaveforms()
}

const pumpThumbnails = () => {
  const next = nextReady(thumbnailJobs)
  state.thumbnails = next !== null
  if (!next) return
  void thumbnails(next.assetId, next.source, next.taken).finally(() => {
    retired.splice(0).forEach((open) => void open.then(closeVisual, () => {}))
    pumpThumbnails()
  })
}

const pumpWaveforms = () => {
  const next = nextReady(waveformJobs)
  state.waveforms = next !== null
  if (!next) return
  void waveform(next.source)
    .catch(() => null)
    .then((result) => {
      next.taken.forEach((port, index) =>
        reply(
          port,
          { type: 'waveform', assetId: next.assetId, waveform: result },
          result && index === next.taken.length - 1 ? [result.peaks.buffer] : []
        )
      )
      pumpWaveforms()
    })
}

const thumbnails = async (
  assetId: string,
  source: MediaSource,
  jobs: Job[]
) => {
  const times = [...new Set(jobs.map((job) => job.sourceUs))].sort(
    (a, b) => a - b
  )
  const deliver = (sourceUs: number, bitmap: ImageBitmap | null) => {
    const ports = jobs
      .filter((job) => job.sourceUs === sourceUs)
      .map((job) => job.port)
    ports.forEach((port, index) =>
      reply(
        port,
        { type: 'thumbnail', assetId, sourceUs, bitmap },
        bitmap && index === ports.length - 1 ? [bitmap] : []
      )
    )
  }
  const visual = await visualFor(assetId, source).catch(() => NONE)
  if (visual.kind === 'image') {
    const copies = await Promise.all(
      times.map((sourceUs) =>
        createImageBitmap(visual.bitmap).then(
          (bitmap) => ({ sourceUs, bitmap }),
          () => ({ sourceUs, bitmap: null })
        )
      )
    )
    copies.forEach((copy) => deliver(copy.sourceUs, copy.bitmap))
    return
  }
  if (visual.kind === 'none') {
    times.forEach((sourceUs) => deliver(sourceUs, null))
    return
  }
  const waiting = [...times]
  try {
    for await (const wrapped of visual.sink.canvasesAtTimestamps(
      times.map((us) => Math.max(visual.firstSeconds, us / 1_000_000))
    )) {
      const canvas = wrapped?.canvas
      deliver(
        waiting.shift()!,
        canvas instanceof OffscreenCanvas
          ? canvas.transferToImageBitmap()
          : null
      )
    }
  } finally {
    waiting.forEach((sourceUs) => deliver(sourceUs, null))
  }
}

const visualFor = (assetId: string, source: MediaSource) => {
  const known = visuals.get(assetId)
  if (known?.blob === source.visual) return known.open
  if (known) retired.push(known.open)
  const open = openVisual(source)
  visuals.set(assetId, { blob: source.visual, open })
  return open
}

const openVisual = async (source: MediaSource): Promise<Visual> => {
  if (source.kind === 'audio') return NONE
  if (source.kind === 'image')
    return {
      kind: 'image',
      bitmap: await createImageBitmap(source.visual, {
        resizeWidth: THUMBNAIL_WIDTH,
        resizeQuality: 'medium',
      }),
    }
  const input = new Input({
    formats: ALL_FORMATS,
    source: new BlobSource(source.visual),
  })
  const track = await input.getPrimaryVideoTrack()
  if (!track) {
    input.dispose()
    return NONE
  }
  return {
    kind: 'video',
    input,
    sink: new CanvasSink(track, { width: THUMBNAIL_WIDTH }),
    firstSeconds: await track.getFirstTimestamp(),
  }
}

const closeVisual = (visual: Visual) => {
  if (visual.kind === 'video') visual.input.dispose()
  if (visual.kind === 'image') visual.bitmap.close()
}

const waveform = async (source: MediaSource) => {
  if (source.kind === 'image') return null
  const input = new Input({
    formats: ALL_FORMATS,
    source: new BlobSource(source.audio),
  })
  try {
    const track = await input.getPrimaryAudioTrack()
    if (!track) return null
    const peaks = new Float32Array(
      Math.ceil((await track.computeDuration()) * PEAKS_PER_SECOND) + 1
    )
    const scratch = { channel: new Float32Array(0) }
    for await (const sample of new AudioSampleSink(track).samples()) {
      if (scratch.channel.length < sample.numberOfFrames)
        scratch.channel = new Float32Array(sample.numberOfFrames)
      const channel = scratch.channel.subarray(0, sample.numberOfFrames)
      sample.copyTo(channel, { format: 'f32-planar', planeIndex: 0 })
      addPeaks(
        peaks,
        channel,
        sample.sampleRate,
        sample.timestamp,
        PEAKS_PER_SECOND
      )
      sample.close()
    }
    return { peaksPerSecond: PEAKS_PER_SECOND, peaks }
  } finally {
    input.dispose()
  }
}

const listen = (port: MessagePort) => {
  port.addEventListener('message', (event: MessageEvent<MediaRequest>) => {
    const request = event.data
    if (request.type === 'thumbnails')
      request.requests.forEach((wanted) =>
        queue(thumbnailJobs, wanted.assetId, {
          port,
          sourceUs: wanted.sourceUs,
        })
      )
    if (request.type === 'waveforms')
      request.assetIds.forEach((assetId) => queue(waveformJobs, assetId, port))
    answerUnavailable()
    pump()
  })
  port.start()
}

self.addEventListener('message', (event: MessageEvent<MediaCommand>) => {
  const command = event.data
  if (command.type === 'connect') listen(command.port)
  if (command.type !== 'sources') return
  sources.clear()
  Object.entries(command.sources).forEach(([assetId, source]) =>
    sources.set(assetId, source)
  )
  ;[...visuals.keys()]
    .filter((assetId) => !sources.has(assetId))
    .forEach((assetId) => {
      retired.push(visuals.get(assetId)!.open)
      visuals.delete(assetId)
    })
  if (!state.thumbnails)
    retired.splice(0).forEach((open) => void open.then(closeVisual, () => {}))
  answerUnavailable()
  pump()
})
