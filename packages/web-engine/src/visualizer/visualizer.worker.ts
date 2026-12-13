import { AudioSampleSink, type InputAudioTrack } from 'mediabunny'
import { encodeAvc } from '../derived/avc.ts'
import { mediaJobWorker, openMedia } from '../derived/worker.ts'
import { barRects, spectrumLevels, waveformLevels } from './bars.ts'
import { createSpectrum, FFT_SIZE } from './fft.ts'
import { VISUALIZER_SIZE, visualizerKey } from './style.ts'

const BANDS = 48
const COLUMNS = 96
const WAVE_WINDOW = 4096
const BITRATE = 6_000_000

mediaJobWorker(async (job, report, signal) => {
  const style = job.style
  if (!style) throw new Error('Missing visualizer style')
  using input = openMedia(job.source)
  const track = await input.getPrimaryAudioTrack()
  if (!track) throw new Error('The source has no audio track')
  if (!(await track.canDecode()))
    throw new Error('Platform audio decoder unavailable')
  const pcm = await readMono(track, job.inUs, job.outUs, signal)
  report(0.2)
  const frameCount = Math.ceil(((job.outUs - job.inUs) * style.fps) / 1e6)
  const key = visualizerKey(style.color)
  const spectrum = createSpectrum()
  let levels = new Float32Array(BANDS)
  await encodeAvc(
    job.output,
    VISUALIZER_SIZE,
    BITRATE,
    undefined,
    signal,
    async (context, write) => {
      for (let frame = 0; frame < frameCount; frame++) {
        signal.throwIfAborted()
        const startUs = Math.round((frame * 1e6) / style.fps)
        const center = Math.round(
          ((startUs + 500_000 / style.fps) * pcm.sampleRate) / 1e6
        )
        const start = center - FFT_SIZE / 2
        const waveStart = center - WAVE_WINDOW / 2
        const columns =
          style.mode === 'spectrum'
            ? (levels = spectrumLevels(
                spectrum(pcm.samples, start),
                pcm.sampleRate,
                BANDS,
                levels
              ))
            : waveformLevels(pcm.samples, waveStart, WAVE_WINDOW, COLUMNS)
        context.fillStyle = key
        context.fillRect(0, 0, VISUALIZER_SIZE.width, VISUALIZER_SIZE.height)
        context.fillStyle = style.color
        for (const bar of barRects(
          columns,
          style.mode,
          VISUALIZER_SIZE.width,
          VISUALIZER_SIZE.height
        ))
          context.fillRect(bar.x, bar.y, bar.width, bar.height)
        // oxlint-disable-next-line eslint/no-await-in-loop -- Frames must enter the encoder in order.
        await write(startUs, Math.round(1e6 / style.fps))
        if (frame % 8 === 0) report(0.2 + (0.79 * frame) / frameCount)
      }
    }
  )
  return VISUALIZER_SIZE
})

const readMono = async (
  track: InputAudioTrack,
  inUs: number,
  outUs: number,
  signal: AbortSignal
) => {
  const sampleRate = track.sampleRate
  const total = Math.ceil(((outUs - inUs) * sampleRate) / 1e6) + WAVE_WINDOW
  const samples = new Float32Array(total)
  const first = inUs / 1e6
  const sink = new AudioSampleSink(track)
  for await (const sample of sink.samples(
    Math.max(0, first - WAVE_WINDOW / sampleRate),
    outUs / 1e6 + WAVE_WINDOW / sampleRate
  )) {
    using chunk = sample
    signal.throwIfAborted()
    const planes = Array.from(
      { length: chunk.numberOfChannels },
      (_, plane) => {
        const values = new Float32Array(chunk.numberOfFrames)
        chunk.copyTo(values, { format: 'f32-planar', planeIndex: plane })
        return values
      }
    )
    const offset = Math.round((chunk.timestamp - first) * sampleRate)
    for (let index = 0; index < chunk.numberOfFrames; index++) {
      const target = offset + index
      if (target < 0 || target >= total) continue
      samples[target] =
        planes.reduce((sum, plane) => sum + plane[index]!, 0) / planes.length
    }
  }
  return { samples, sampleRate }
}
