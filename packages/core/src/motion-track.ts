import { Option, Schema } from 'effect'

export const MOTION_TRACK_VERSION = 1

export const MOTION_SAMPLE_INTERVAL_US = 30_000
export const MOTION_ANALYSIS_SIZE = 320

const PositiveInt = Schema.Int.check(Schema.isGreaterThanOrEqualTo(1))

const Samples = Schema.Array(Schema.Finite)

export const alignedSamples = (
  timesUs: readonly number[],
  channels: readonly (readonly number[])[]
) =>
  timesUs.every((time, index) => index === 0 || time > timesUs[index - 1]!) &&
  channels.every((samples) => samples.length === timesUs.length)

export const MotionTrack = Schema.Struct({
  version: Schema.Literal(MOTION_TRACK_VERSION),
  width: PositiveInt,
  height: PositiveInt,
  timesUs: Schema.Array(Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))),
  dx: Samples,
  dy: Samples,
  rotation: Samples,
  scale: Schema.Array(Schema.Finite.check(Schema.isGreaterThan(0))),
}).check(
  Schema.makeFilter(
    (track: {
      timesUs: readonly number[]
      dx: readonly number[]
      dy: readonly number[]
      rotation: readonly number[]
      scale: readonly number[]
    }) =>
      alignedSamples(track.timesUs, [
        track.dx,
        track.dy,
        track.rotation,
        track.scale,
      ])
  )
)
export type MotionTrack = typeof MotionTrack.Type

const decode = Schema.decodeUnknownOption(Schema.fromJsonString(MotionTrack))

export const decodeMotionTrack = (json: string): MotionTrack | null =>
  Option.getOrNull(decode(json))

export const motionTrackKey = (assetId: string) => `${assetId}.motion`
