import {
  ALL_FORMATS,
  AudioSampleSink,
  BlobSource,
  Input,
  VideoSampleSink,
} from 'mediabunny'
import { registerHevc } from '../hevc.ts'
import { cachedPeaks } from './peaks-file.ts'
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

const sources = new Map<string, MediaSource | null>()
const thumbnailJobs = new Map<string, Job[]>()
const waveformJobs = new Map<string, MessagePort[]>()
const started = new Set<string>()
const state = {
  thumbnails: false,
  waveforms: false,
  port: null as MessagePort | null,
}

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

const nextReady = <T>(jobs: Map<string, T[]>, first?: string) => {
  const assetId = first ?? [...jobs.keys()].find((id) => sources.get(id))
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
  const firstAsset = [...thumbnailJobs.keys()].find(
    (id) => sources.get(id) && !started.has(id)
  )
  const next = nextReady(thumbnailJobs, firstAsset)
  state.thumbnails = next !== null
  if (!next) return
  started.add(next.assetId)
  const firstUs = next.taken[0]!.sourceUs
  const batch = firstAsset
    ? next.taken.filter((job) => job.sourceUs === firstUs)
    : next.taken
  if (batch.length !== next.taken.length)
    thumbnailJobs.set(
      next.assetId,
      next.taken.filter((job) => job.sourceUs !== firstUs)
    )
  void thumbnails(next.source, batch, next.assetId).finally(pumpThumbnails)
}

const pumpWaveforms = () => {
  const next = nextReady(waveformJobs)
  state.waveforms = next !== null
  if (!next) return
  void waveform(next.source, next.assetId)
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
  source: MediaSource,
  jobs: Job[],
  assetId: string
) => {
  const pending = new Map<number, Job[]>()
  jobs.forEach((job) => {
    const group = pending.get(job.sourceUs)
    if (!group) {
      pending.set(job.sourceUs, [job])
      return
    }
    group.push(job)
  })
  const times = [...pending.keys()].sort((a, b) => a - b)
  const deliver = (sourceUs: number, bitmap: ImageBitmap | null) => {
    const group = pending.get(sourceUs)!
    pending.delete(sourceUs)
    group.forEach((job, index) =>
      reply(
        job.port,
        { type: 'thumbnail', assetId, sourceUs, bitmap },
        bitmap && index === group.length - 1 ? [bitmap] : []
      )
    )
  }

  try {
    if (source.kind === 'image') {
      const bitmap = await createImageBitmap(source.visual, {
        resizeWidth: THUMBNAIL_WIDTH,
        resizeQuality: 'medium',
      })
      try {
        for (const time of times) {
          // oxlint-disable-next-line eslint/no-await-in-loop -- Transfer a separate bitmap for each thumbnail.
          deliver(time, await createImageBitmap(bitmap))
        }
      } finally {
        bitmap.close()
      }
    }
    if (source.kind === 'video')
      await videoThumbnails(source.visual, times, deliver)
  } catch {
    return
  } finally {
    pending.forEach((_, time) => deliver(time, null))
  }
}

const videoThumbnails = async (
  blob: Blob,
  times: number[],
  deliver: (sourceUs: number, bitmap: ImageBitmap | null) => void
) => {
  const input = new Input({
    formats: ALL_FORMATS,
    source: new BlobSource(blob),
  })
  try {
    const track = await input.getPrimaryVideoTrack()
    if (!track) return
    const first = await track.getFirstTimestamp()
    const scale =
      THUMBNAIL_WIDTH / Math.max(track.displayWidth, track.displayHeight)
    const canvas = new OffscreenCanvas(
      Math.max(1, Math.round(track.displayWidth * scale)),
      Math.max(1, Math.round(track.displayHeight * scale))
    )
    const context = canvas.getContext('2d', {
      alpha: false,
      willReadFrequently: true,
    })
    if (!context) return
    let index = 0
    for await (const sample of new VideoSampleSink(track).samplesAtTimestamps(
      times.map((time) => Math.max(first, time / 1_000_000))
    )) {
      if (sample) {
        try {
          sample.draw(context, 0, 0, canvas.width, canvas.height)
        } finally {
          sample.close()
        }
      }
      deliver(times[index++]!, sample ? canvas.transferToImageBitmap() : null)
    }
  } finally {
    input.dispose()
  }
}

const waveform = async (source: MediaSource, assetId: string) => {
  if (source.kind === 'image') return null
  const peaks = await cachedPeaks(
    assetId,
    source.audio,
    () => measurePeaks(source.audio),
    () => sources.has(assetId)
  )
  return peaks && { peaksPerSecond: PEAKS_PER_SECOND, peaks }
}

const measurePeaks = async (audio: File) => {
  const input = new Input({
    formats: ALL_FORMATS,
    source: new BlobSource(audio),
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
    return peaks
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
    void registerHevc().then(pump)
  })
  port.start()
}

self.addEventListener('message', (event: MessageEvent<MediaCommand>) => {
  const command = event.data
  if (command.type === 'connect') {
    state.port = command.port
    listen(command.port)
    return
  }
  const ready = Object.keys(command.sources).filter(
    (id) => command.sources[id] && !sources.get(id)
  )
  sources.clear()
  Object.entries(command.sources).forEach(([assetId, source]) =>
    sources.set(assetId, source)
  )
  started.forEach((id) => {
    if (!sources.has(id)) started.delete(id)
  })
  if (ready.length > 0 && state.port)
    reply(state.port, { type: 'sources-ready', assetIds: ready })
  answerUnavailable()
  pump()
})
