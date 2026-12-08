import { Option, Schema } from 'effect'
import { alignedSamples, Samples, Scales, Times } from './motion-track.ts'

export const STABILIZATION_VERSION = 1

export const STABILIZATION_TOLERANCE_US = 2_000

export const Stabilization = Schema.Struct({
  version: Schema.Literal(STABILIZATION_VERSION),
  zoom: Schema.Finite.check(Schema.isGreaterThanOrEqualTo(1)),
  timesUs: Times,
  tx: Samples,
  ty: Samples,
  rotation: Samples,
  scale: Scales,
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

export const requiredZoom = (correction: Correction, aspect: number) =>
  zoomOf(
    correction.tx,
    correction.ty,
    correction.rotation,
    correction.scale,
    aspect
  )

export const zoomOf = (
  tx: number,
  ty: number,
  rotation: number,
  scale: number,
  aspect: number
) => {
  const cos = Math.cos(rotation)
  const sin = Math.sin(rotation)
  const cornerZoom = (cornerX: number, cornerY: number) => {
    const x = (cornerX - tx) * aspect
    const y = cornerY - ty
    return Math.max(
      (Math.abs(cos * x + sin * y) * 2) / aspect,
      Math.abs(cos * y - sin * x) * 2
    )
  }
  return (
    Math.max(
      cornerZoom(-0.5, -0.5),
      cornerZoom(0.5, -0.5),
      cornerZoom(-0.5, 0.5),
      cornerZoom(0.5, 0.5)
    ) / scale
  )
}

export const sampleStabilization = (
  stabilization: Stabilization,
  timeUs: number,
  out: Correction = { ...IDENTITY }
): Correction => {
  const times = stabilization.timesUs
  if (times.length === 0) return Object.assign(out, IDENTITY)
  const index = Math.max(
    0,
    firstAfter(times, timeUs + STABILIZATION_TOLERANCE_US, 0, times.length) - 1
  )
  out.tx = stabilization.tx[index]!
  out.ty = stabilization.ty[index]!
  out.rotation = stabilization.rotation[index]!
  out.scale = stabilization.scale[index]!
  return out
}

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
