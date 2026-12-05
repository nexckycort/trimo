const SECOND_US = 1_000_000
const FRAME_STEPS = [1, 2, 5, 10]
const SECOND_STEPS = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600]
const MINOR_COUNTS = [10, 5, 4, 2]
export const MIN_LABEL_PX = 80
const MIN_MINOR_PX = 10

export type RulerTicks = { stepUs: number; minorCount: number }

export const rulerTicks = (pxPerSecond: number, fps: number): RulerTicks => {
  const frameUs = SECOND_US / fps
  const frames = FRAME_STEPS.find(
    (step) =>
      step < fps && ((step * frameUs) / SECOND_US) * pxPerSecond >= MIN_LABEL_PX
  )
  if (frames !== undefined)
    return {
      stepUs: frames * frameUs,
      minorCount: minorCount(frames * frameUs, pxPerSecond, frames),
    }
  const seconds =
    SECOND_STEPS.find((step) => step * pxPerSecond >= MIN_LABEL_PX) ??
    Math.ceil(MIN_LABEL_PX / pxPerSecond / 3600) * 3600
  return {
    stepUs: seconds * SECOND_US,
    minorCount: minorCount(
      seconds * SECOND_US,
      pxPerSecond,
      seconds === 1 ? fps : seconds
    ),
  }
}

const minorCount = (stepUs: number, pxPerSecond: number, units: number) =>
  MINOR_COUNTS.find(
    (count) =>
      units % count === 0 &&
      ((stepUs / count) * pxPerSecond) / SECOND_US >= MIN_MINOR_PX
  ) ?? 1

const two = (value: number) => (value < 10 ? `0${value}` : `${value}`)

export const rulerLabel = (timeUs: number, fps: number) => {
  const frame = Math.round(((timeUs % SECOND_US) * fps) / SECOND_US)
  if (frame !== 0 && frame !== fps) return `${frame}f`
  const total = Math.round(timeUs / SECOND_US)
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor(total / 60) % 60
  const seconds = total % 60
  return hours > 0
    ? `${hours}:${two(minutes)}:${two(seconds)}`
    : `${minutes}:${two(seconds)}`
}
