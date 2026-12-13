import { CanvasSink, type InputVideoTrack } from 'mediabunny'

const STEP_US = 250_000
const MIN_CHANGE = 0.24

export const pixelChange = (
  before: Uint8ClampedArray,
  after: Uint8ClampedArray
) => {
  let sum = 0
  for (let i = 0; i < before.length; i += 4) {
    sum +=
      Math.abs((before[i] ?? 0) - (after[i] ?? 0)) +
      Math.abs((before[i + 1] ?? 0) - (after[i + 1] ?? 0)) +
      Math.abs((before[i + 2] ?? 0) - (after[i + 2] ?? 0))
  }
  return sum / ((before.length / 4) * 3 * 255)
}

export const analyzeShots = async (
  track: InputVideoTrack,
  startUs: number,
  endUs: number
) => {
  const first = Math.max(
    startUs,
    Math.ceil((await track.getFirstTimestamp()) * 1e6)
  )
  const timestamps = Array.from(
    { length: Math.max(0, Math.ceil((endUs - first) / STEP_US)) },
    (_, index) => (first + index * STEP_US) / 1e6
  )
  const sink = new CanvasSink(track, {
    width: 48,
    height: 48,
    fit: 'fill',
    poolSize: 1,
  })
  let previous: ImageData | undefined
  let previousTimeUs = -1
  let sampledFrames = 0
  const cuts: { timeUs: number; previousTimeUs: number; score: number }[] = []
  for await (const frame of sink.canvasesAtTimestamps(timestamps)) {
    if (!(frame?.canvas instanceof OffscreenCanvas)) continue
    const timestamp = Math.round(frame.timestamp * 1e6)
    if (timestamp === previousTimeUs) continue
    const pixels = frame.canvas
      .getContext('2d')
      ?.getImageData(0, 0, frame.canvas.width, frame.canvas.height)
    if (!pixels) continue
    const score = previous ? pixelChange(previous.data, pixels.data) : 0
    if (score >= MIN_CHANGE)
      cuts.push({
        timeUs: timestamp,
        previousTimeUs,
        score: Math.round(score * 1000) / 1000,
      })
    previous = pixels
    previousTimeUs = timestamp
    sampledFrames += 1
  }
  return {
    sampleIntervalUs: STEP_US,
    sampledFrames,
    threshold: MIN_CHANGE,
    cuts,
  }
}
