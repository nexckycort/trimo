import { Option, Schema } from 'effect'

export const MOTION_TRACK_VERSION = 2

export const MOTION_SAMPLE_INTERVAL_US = 15_000
export const MOTION_ANALYSIS_SIZE = 320
export const MIN_MOTION_CONFIDENCE = 0.5

const PositiveInt = Schema.Int.check(Schema.isGreaterThanOrEqualTo(1))

const samplesWhere = (valid: (value: number) => boolean) =>
  Schema.declare(
    (input: unknown): input is readonly number[] =>
      Array.isArray(input) &&
      input.every((value) => typeof value === 'number' && valid(value))
  )

export const Samples = samplesWhere(Number.isFinite)

export const Scales = samplesWhere(
  (value) => Number.isFinite(value) && value > 0
)

export const Confidences = samplesWhere(
  (value) => Number.isFinite(value) && value >= 0 && value <= 1
)

const Flags = Schema.declare(
  (input: unknown): input is readonly boolean[] =>
    Array.isArray(input) && input.every((value) => typeof value === 'boolean')
)

export const Times = samplesWhere(
  (value) => Number.isSafeInteger(value) && value >= 0
)

export const alignedSamples = (
  timesUs: readonly number[],
  channels: readonly (readonly unknown[])[]
) =>
  timesUs.every((time, index) => index === 0 || time > timesUs[index - 1]!) &&
  channels.every((samples) => samples.length === timesUs.length)

export const MotionTrack = Schema.Struct({
  version: Schema.Literal(MOTION_TRACK_VERSION),
  width: PositiveInt,
  height: PositiveInt,
  timesUs: Times,
  dx: Samples,
  dy: Samples,
  rotation: Samples,
  scale: Scales,
  confidence: Confidences,
  cut: Flags,
}).check(
  Schema.makeFilter(
    (track: {
      timesUs: readonly number[]
      dx: readonly number[]
      dy: readonly number[]
      rotation: readonly number[]
      scale: readonly number[]
      confidence: readonly number[]
      cut: readonly boolean[]
    }) =>
      alignedSamples(track.timesUs, [
        track.dx,
        track.dy,
        track.rotation,
        track.scale,
        track.confidence,
        track.cut,
      ])
  )
)
export type MotionTrack = typeof MotionTrack.Type

const decode = Schema.decodeUnknownOption(Schema.fromJsonString(MotionTrack))

export const decodeMotionTrack = (json: string): MotionTrack | null =>
  Option.getOrNull(decode(json))

export const motionTrackKey = (assetId: string, estimator: string) =>
  `${assetId}.motion${MOTION_TRACK_VERSION}-${estimator}`
