import { VideoSampleSink } from 'mediabunny'
import { encodeAvc, fitMedia } from '../derived/avc.ts'
import type { MediaJobRequest } from '../derived/protocol.ts'
import { mediaJobWorker, openMedia } from '../derived/worker.ts'
import { grayscalePng } from './png.ts'
import { createPersonSegmenter } from './segmenter.ts'

mediaJobWorker(async (job, report, signal) => {
  if (job.kind === 'image') return photoMatte(job, signal)
  using input = openMedia(job.source)
  const track = await input.getPrimaryVideoTrack()
  if (!track) throw new Error('Cutout source has no video track')
  const size = fitMedia(track.displayWidth, track.displayHeight, 360)
  const source = new OffscreenCanvas(size.width, size.height)
  const draw = source.getContext('2d', { alpha: false })
  if (!draw) throw new Error('Could not initialize the cutout canvas')
  const sink = new VideoSampleSink(track)
  await encodeAvc(
    job.output,
    size,
    800_000,
    undefined,
    signal,
    async (context, write) => {
      using segmenter = await createPersonSegmenter(true, signal)
      let previousUs = -1
      let lastDurationUs = 0
      for await (const sample of sink.samples(
        job.inUs / 1_000_000,
        job.outUs / 1_000_000
      )) {
        using frame = sample
        signal.throwIfAborted()
        const timeUs = Math.max(frame.microsecondTimestamp, job.inUs)
        if (timeUs <= previousUs) continue
        if (previousUs >= 0)
          await write(previousUs - job.inUs, timeUs - previousUs)
        frame.draw(draw, 0, 0, size.width, size.height)
        segmenter.segment(source, timeUs)
        context.drawImage(segmenter.mask, 0, 0, size.width, size.height)
        previousUs = timeUs
        lastDurationUs =
          frame.microsecondTimestamp + frame.microsecondDuration - timeUs
        report((0.99 * (timeUs - job.inUs)) / (job.outUs - job.inUs))
      }
      segmenter.requirePerson()
      await write(
        previousUs - job.inUs,
        Math.min(job.outUs - previousUs, Math.max(1, lastDurationUs))
      )
    }
  )
  return size
})

const photoMatte = async (job: MediaJobRequest, signal: AbortSignal) => {
  const image = await createImageBitmap(job.source, {
    imageOrientation: 'from-image',
  })
  const size = fitMedia(image.width, image.height, 720, 1)
  const source = new OffscreenCanvas(size.width, size.height)
  const draw = source.getContext('2d', {
    alpha: false,
    willReadFrequently: true,
  })
  try {
    if (!draw) throw new Error('Could not initialize the cutout canvas')
    draw.drawImage(image, 0, 0, size.width, size.height)
  } finally {
    image.close()
  }
  using segmenter = await createPersonSegmenter(false, signal)
  segmenter.segment(source, 0)
  segmenter.requirePerson()
  draw.drawImage(segmenter.mask, 0, 0, size.width, size.height)
  const png = await grayscalePng(
    draw.getImageData(0, 0, size.width, size.height)
  )
  await png.stream().pipeTo(await job.output.createWritable(), { signal })
  return size
}
