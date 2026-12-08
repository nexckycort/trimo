import { VideoSampleSink } from 'mediabunny'
import { openMedia } from '../derived/worker.ts'
import { createMotionEstimator } from './estimate.ts'
import type { MotionEvent, MotionRequest } from './protocol.ts'
import { analysisSize, createMotionTrack } from './track.ts'

declare const self: DedicatedWorkerGlobalScope

const PROGRESS_INTERVAL_MS = 100

const send = (event: MotionEvent) => self.postMessage(event, [])

self.addEventListener('message', (event: MessageEvent<MotionRequest>) => {
  void analyze(event.data.source).then(
    (track) => send({ track }),
    (error: unknown) =>
      send({ error: error instanceof Error ? error.message : String(error) })
  )
})

const analyze = async (source: Blob) => {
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
  const startUs = (await video.getFirstTimestamp()) * 1_000_000
  const spanUs = Math.max(
    1,
    (await video.computeDuration()) * 1_000_000 - startUs
  )
  const estimator = createMotionEstimator(size.width, size.height)
  const track = createMotionTrack(size.width, size.height)
  let reportedAt = 0
  for await (const sample of new VideoSampleSink(video).samples()) {
    using frame = sample
    const timeUs = frame.microsecondTimestamp
    if (!track.wants(timeUs)) continue
    frame.draw(context, 0, 0, size.width, size.height)
    track.add(
      timeUs,
      estimator.next(context.getImageData(0, 0, size.width, size.height).data)
    )
    const now = performance.now()
    if (now - reportedAt < PROGRESS_INTERVAL_MS) continue
    reportedAt = now
    send({ progress: Math.min(0.99, Math.max(0, (timeUs - startUs) / spanUs)) })
  }
  return track.encode()
}
