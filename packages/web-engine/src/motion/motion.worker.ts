import { type VideoSample, VideoSampleSink } from 'mediabunny'
import { epochMs, type PreviewActivity, previewBusy } from '../activity.ts'
import { openMedia } from '../derived/worker.ts'
import { registerHevc } from '../hevc.ts'
import {
  createMotionEstimator,
  motionModuleUrl,
  streamMotionModule,
} from './estimate.ts'
import type { MotionEvent, MotionRequest } from './protocol.ts'
import { analysisSize, createMotionTrack } from './track.ts'

declare const self: DedicatedWorkerGlobalScope

const PROGRESS_INTERVAL_MS = 100
const BUSY_PAUSE_MS = 40
const LUMA_FIRST = new Set([
  'I420',
  'I420A',
  'I422',
  'I422A',
  'I444',
  'I444A',
  'NV12',
])

const send = (event: MotionEvent) => self.postMessage(event, [])

const state: { previews: PreviewActivity[] } = { previews: [] }

self.addEventListener('message', (event: MessageEvent<MotionRequest>) => {
  if ('previews' in event.data) {
    state.previews = event.data.previews
    return
  }
  void analyze(event.data.source).then(
    (track) => send({ track }),
    (error: unknown) =>
      send({ error: error instanceof Error ? error.message : String(error) })
  )
})

const analyze = async (source: Blob) => {
  await registerHevc()
  using input = openMedia(source)
  const video = await input.getPrimaryVideoTrack()
  if (!video) throw new Error('Motion source has no video track')
  const size = analysisSize(video.displayWidth, video.displayHeight)
  const canvas = new OffscreenCanvas(size.width, size.height)
  const context = canvas.getContext('2d', {
    alpha: false,
    willReadFrequently: true,
  })
  if (!context) throw new Error('Could not initialize the motion canvas')
  context.imageSmoothingQuality = 'medium'
  const startUs = (await video.getFirstTimestamp()) * 1_000_000
  const spanUs = Math.max(
    1,
    (await video.computeDuration()) * 1_000_000 - startUs
  )
  const estimator = createMotionEstimator(
    await streamMotionModule(await fetch(motionModuleUrl)),
    size.width,
    size.height
  )
  const track = createMotionTrack(size.width, size.height)
  let reportedAt = 0
  for await (const sample of new VideoSampleSink(video).samples()) {
    using frame = sample
    const timeUs = frame.microsecondTimestamp
    if (!track.wants(timeUs)) continue
    if (previewBusy(state.previews, epochMs()))
      await new Promise((resolve) => setTimeout(resolve, BUSY_PAUSE_MS))
    track.add(timeUs, await estimate(frame, context, estimator))
    const now = performance.now()
    if (now - reportedAt < PROGRESS_INTERVAL_MS) continue
    reportedAt = now
    send({ progress: Math.min(0.99, Math.max(0, (timeUs - startUs) / spanUs)) })
  }
  return track.encode()
}

const estimate = async (
  frame: VideoSample,
  context: OffscreenCanvasRenderingContext2D,
  estimator: ReturnType<typeof createMotionEstimator>
) => {
  const width = context.canvas.width
  const height = context.canvas.height
  const factor = frame.visibleRect.width / width
  if (
    frame.rotation !== 0 ||
    !LUMA_FIRST.has(frame.format ?? '') ||
    !Number.isInteger(factor) ||
    frame.visibleRect.height !== factor * height ||
    frame.squarePixelWidth !== frame.visibleRect.width
  ) {
    frame.draw(context, 0, 0, width, height)
    return estimator.nextRgba(context.getImageData(0, 0, width, height).data)
  }
  const plane = (
    await frame.copyTo(estimator.bytes(frame.allocationSize()))
  )[0]!
  return estimator.nextPlane(plane.offset, plane.stride, factor)
}
