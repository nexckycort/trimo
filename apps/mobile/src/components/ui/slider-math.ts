export type SliderRange = { min: number; max: number; step: number }

const DETENT_PULL = 0.02

export const clampValue = (value: number, min: number, max: number) => {
  'worklet'
  return Math.min(Math.max(value, min), max)
}

export const ratioOf = (value: number, range: SliderRange) => {
  'worklet'
  const span = range.max - range.min
  return span > 0 ? clampValue((value - range.min) / span, 0, 1) : 0
}

export const steppedValue = (value: number, range: SliderRange) => {
  'worklet'
  const clamped = clampValue(value, range.min, range.max)
  if (range.step <= 0) return clamped
  const steps = Math.round((clamped - range.min) / range.step)
  const decimals = Math.min(
    10,
    Math.max(0, -Math.floor(Math.log10(range.step)))
  )
  const factor = 10 ** decimals
  return clampValue(
    Math.round((range.min + steps * range.step) * factor) / factor,
    range.min,
    range.max
  )
}

export const valueAtX = (x: number, width: number, range: SliderRange) => {
  'worklet'
  const ratio = width > 0 ? clampValue(x / width, 0, 1) : 0
  return steppedValue(range.min + ratio * (range.max - range.min), range)
}

export const nudgedValue = (
  value: number,
  x: number,
  width: number,
  nudge: number,
  range: SliderRange,
  reach: number
) => {
  'worklet'
  const offset = x - ratioOf(value, range) * width
  if (Math.abs(offset) <= reach) return value
  return steppedValue(value + Math.sign(offset) * nudge, range)
}

export const snapToDetent = (
  value: number,
  detent: number | undefined,
  range: SliderRange
) => {
  'worklet'
  if (detent === undefined) return value
  const pull = Math.max(range.step, (range.max - range.min) * DETENT_PULL)
  return Math.abs(value - detent) <= pull ? detent : value
}

export const accessibilityStep = (range: SliderRange) =>
  Math.max(range.step, (range.max - range.min) / 20)

export const formatPercent = (value: number) => {
  'worklet'
  return `${Math.round(value * 100)}%`
}

export const formatSeconds = (seconds: number) => {
  'worklet'
  return `${seconds.toFixed(1)} s`
}
