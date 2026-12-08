import { Option, Schema } from 'effect'
import { alignedSamples, type MotionTrack } from './motion-track.ts'
import { clamp } from './timeline.ts'

export const STABILIZATION_VERSION = 1

const MIN_SMOOTHING_US = 150_000
const MAX_SMOOTHING_US = 1_000_000
const MIN_CROP = 0.04
const MAX_CROP = 0.15
const MAX_STEP_SHIFT = 0.25
const MAX_STEP_TURN = 0.35
const MAX_STEP_LOG_SCALE = 0.25
const FIT_STEPS = 12

const Samples = Schema.Array(Schema.Finite)

export const Stabilization = Schema.Struct({
  version: Schema.Literal(STABILIZATION_VERSION),
  zoom: Schema.Finite.check(Schema.isGreaterThanOrEqualTo(1)),
  timesUs: Schema.Array(Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))),
  tx: Samples,
  ty: Samples,
  rotation: Samples,
  scale: Schema.Array(Schema.Finite.check(Schema.isGreaterThan(0))),
}).check(
  Schema.makeFilter(
    (file: {
      timesUs: readonly number[]
      tx: readonly number[]
      ty: readonly number[]
      rotation: readonly number[]
      scale: readonly number[]
    }) =>
      alignedSamples(file.timesUs, [
        file.tx,
        file.ty,
        file.rotation,
        file.scale,
      ])
  )
)
export type Stabilization = typeof Stabilization.Type

export type Correction = {
  tx: number
  ty: number
  rotation: number
  scale: number
}

const IDENTITY: Correction = { tx: 0, ty: 0, rotation: 0, scale: 1 }

const decode = Schema.decodeUnknownOption(Schema.fromJsonString(Stabilization))

export const decodeStabilization = (json: string): Stabilization | null =>
  Option.getOrNull(decode(json))

export const encodeStabilization = (stabilization: Stabilization) =>
  JSON.stringify(stabilization)

export const smoothingUs = (strength: number) =>
  Math.round(
    MIN_SMOOTHING_US +
      clamp(strength, 0, 1) * (MAX_SMOOTHING_US - MIN_SMOOTHING_US)
  )

export const maxStabilizationZoom = (strength: number) =>
  1 + MIN_CROP + clamp(strength, 0, 1) * (MAX_CROP - MIN_CROP)

export const requiredZoom = (correction: Correction, aspect: number) => {
  const cos = Math.cos(correction.rotation)
  const sin = Math.sin(correction.rotation)
  return Math.max(
    ...CORNERS.map(([cornerX, cornerY]) => {
      const x = (cornerX - correction.tx) * aspect
      const y = cornerY - correction.ty
      return (
        Math.max(
          (Math.abs(cos * x + sin * y) * 2) / aspect,
          Math.abs(cos * y - sin * x) * 2
        ) / correction.scale
      )
    })
  )
}

export const stabilizationOf = (
  track: MotionTrack,
  strength: number
): Stabilization => {
  const count = track.timesUs.length
  const span = count > 1 ? track.timesUs[count - 1]! - track.timesUs[0]! : 0
  const radius =
    span > 0
      ? Math.max(1, Math.round((smoothingUs(strength) * (count - 1)) / span))
      : 1
  const steady = track.timesUs.map(
    (_, index) =>
      Math.abs(track.dx[index]!) <= MAX_STEP_SHIFT &&
      Math.abs(track.dy[index]!) <= MAX_STEP_SHIFT &&
      Math.abs(track.rotation[index]!) <= MAX_STEP_TURN &&
      Math.abs(Math.log(track.scale[index]!)) <= MAX_STEP_LOG_SCALE
  )
  const residual = (steps: readonly number[]) => {
    const path = accumulate(
      steps.map((step, index) => (steady[index] ? step : 0))
    )
    const smooth = box(box(box(path, radius), radius), radius)
    return path.map((position, index) => smooth[index]! - position)
  }
  const free = {
    tx: residual(track.dx),
    ty: residual(track.dy),
    rotation: residual(track.rotation),
    logScale: residual(track.scale.map(Math.log)),
  }
  const aspect = track.width / track.height
  const maxZoom = maxStabilizationZoom(strength)
  const at = (index: number, gain: number): Correction => ({
    tx: round(free.tx[index]! * gain, 1e5),
    ty: round(free.ty[index]! * gain, 1e5),
    rotation: round(free.rotation[index]! * gain, 1e6),
    scale: round(Math.exp(free.logScale[index]! * gain), 1e5),
  })
  const fits = track.timesUs.map((_, index) =>
    fit((gain) => requiredZoom(at(index, gain), aspect), maxZoom)
  )
  const gains = fits.every((gain) => gain === 1)
    ? fits
    : box(slidingMin(fits, radius), radius, 'hold')
  const corrections = track.timesUs.map((_, index) => at(index, gains[index]!))
  return {
    version: STABILIZATION_VERSION,
    zoom:
      Math.ceil(
        corrections.reduce(
          (zoom, correction) =>
            Math.max(zoom, requiredZoom(correction, aspect)),
          1
        ) * 1e4
      ) / 1e4,
    timesUs: track.timesUs,
    tx: corrections.map((correction) => correction.tx),
    ty: corrections.map((correction) => correction.ty),
    rotation: corrections.map((correction) => correction.rotation),
    scale: corrections.map((correction) => correction.scale),
  }
}

export const sampleStabilization = (
  stabilization: Stabilization,
  timeUs: number
): Correction => {
  const times = stabilization.timesUs
  const last = times.length - 1
  if (last < 0) return IDENTITY
  const at = (index: number): Correction => ({
    tx: stabilization.tx[index]!,
    ty: stabilization.ty[index]!,
    rotation: stabilization.rotation[index]!,
    scale: stabilization.scale[index]!,
  })
  if (timeUs <= times[0]!) return at(0)
  if (timeUs >= times[last]!) return at(last)
  const next = firstAfter(times, timeUs, 0, last)
  const from = at(next - 1)
  const to = at(next)
  const mix = (timeUs - times[next - 1]!) / (times[next]! - times[next - 1]!)
  return {
    tx: from.tx + (to.tx - from.tx) * mix,
    ty: from.ty + (to.ty - from.ty) * mix,
    rotation: from.rotation + (to.rotation - from.rotation) * mix,
    scale: from.scale + (to.scale - from.scale) * mix,
  }
}

const CORNERS = [
  [-0.5, -0.5],
  [0.5, -0.5],
  [-0.5, 0.5],
  [0.5, 0.5],
] as const

const round = (value: number, precision: number) =>
  Math.round(value * precision) / precision + 0

const firstAfter = (
  times: readonly number[],
  timeUs: number,
  low: number,
  high: number
): number => {
  if (low >= high) return low
  const middle = (low + high) >> 1
  return times[middle]! > timeUs
    ? firstAfter(times, timeUs, low, middle)
    : firstAfter(times, timeUs, middle + 1, high)
}

const accumulate = (steps: readonly number[]) => {
  const path: number[] = []
  steps.reduce((position, step, index) => {
    path[index] = position + step
    return path[index]
  }, 0)
  return path
}

const box = (
  values: readonly number[],
  radius: number,
  edge: 'extend' | 'hold' = 'extend'
) => {
  const last = values.length - 1
  const reach = Math.min(radius, last)
  const sums = [0, ...accumulate(values)]
  const mirrored = edge === 'extend' ? 1 : 0
  return values.map((_, index) => {
    const low = index - reach
    const high = index + reach
    const before = Math.max(0, -low)
    const after = Math.max(0, high - last)
    return (
      (sums[Math.min(high, last) + 1]! -
        sums[Math.max(low, 0)]! +
        (1 + mirrored) * (before * values[0]! + after * values[last]!) -
        mirrored *
          (sums[before + 1]! - sums[1]! + sums[last]! - sums[last - after]!)) /
      (2 * reach + 1)
    )
  })
}

const slidingMin = (values: readonly number[], radius: number) =>
  values.map((_, index) =>
    values
      .slice(Math.max(0, index - radius), index + radius + 1)
      .reduce((least, value) => Math.min(least, value), 1)
  )

const fit = (zoomAt: (gain: number) => number, maxZoom: number) => {
  if (zoomAt(1) <= maxZoom) return 1
  return Array.from({ length: FIT_STEPS }).reduce<{
    low: number
    high: number
  }>(
    (range) => {
      const middle = (range.low + range.high) / 2
      return zoomAt(middle) <= maxZoom
        ? { low: middle, high: range.high }
        : { low: range.low, high: middle }
    },
    { low: 0, high: 1 }
  ).low
}
