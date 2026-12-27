import { formatTimecodeWorklet } from './geometry'
const SECOND_US = 1_000_000
const SECOND_STEPS = [1, 2, 5, 10, 20, 30, 60, 120, 300, 600, 1800, 3600]
export const MIN_LABEL_PX = 72
const MIN_DOT_PX = 28

export const rulerStepUs = (pxPerSecond: number, fps: number) => {
  'worklet'
  const frameSteps = [Math.max(1, Math.round(fps / 6)), Math.round(fps / 2)]
  const frames = frameSteps.find(
    (step) => (step / fps) * pxPerSecond >= MIN_LABEL_PX
  )
  if (frames !== undefined) return Math.round((frames * SECOND_US) / fps)
  const seconds =
    SECOND_STEPS.find((step) => step * pxPerSecond >= MIN_LABEL_PX) ??
    SECOND_STEPS[SECOND_STEPS.length - 1]!
  return seconds * SECOND_US
}

export const rulerHasDots = (stepUs: number, pxPerSecond: number) => {
  'worklet'
  return ((stepUs / SECOND_US) * pxPerSecond) / 2 >= MIN_DOT_PX
}

export const rulerLabel = (index: number, stepUs: number, fps: number) => {
  'worklet'
  const framesPerStep = Math.round((stepUs * fps) / SECOND_US)
  const frame = stepUs < SECOND_US ? (index * framesPerStep) % fps : 0
  if (frame !== 0) return `${frame}f`
  return formatTimecodeWorklet(
    Math.round((index * stepUs) / SECOND_US) * SECOND_US
  )
}
