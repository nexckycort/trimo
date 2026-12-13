import { Option, Schema } from 'effect'

export const RecorderPrompter = Schema.Struct({
  visible: Schema.Boolean,
  script: Schema.String,
  speed: Schema.Finite.check(Schema.isBetween({ minimum: 0.5, maximum: 3 })),
  fontSize: Schema.Finite.check(Schema.isBetween({ minimum: 18, maximum: 48 })),
  mirror: Schema.Boolean,
})

export const RecorderPreferences = Schema.Struct({
  quality: Schema.Literals(['1080p', '720p']),
  grid: Schema.Boolean,
  timer: Schema.Literals([0, 3, 10]),
  prompter: RecorderPrompter,
})

export type RecorderPreferences = typeof RecorderPreferences.Type

export type RecorderQuality = RecorderPreferences['quality']

export type CountdownSeconds = RecorderPreferences['timer']

export const DEFAULT_RECORDER_PREFERENCES: RecorderPreferences = {
  quality: '1080p',
  grid: false,
  timer: 0,
  prompter: {
    visible: false,
    script: '',
    speed: 1,
    fontSize: 26,
    mirror: false,
  },
}

export const RECORDER_QUALITY_HEIGHT = { '1080p': 1080, '720p': 720 } as const

export const RECORDER_QUALITY_WIDTH = { '1080p': 1920, '720p': 1280 } as const

export const PROMPTER_UNITS_PER_SECOND = 40

const decode = Schema.decodeUnknownOption(
  Schema.fromJsonString(RecorderPreferences)
)

export const decodeRecorderPreferences = (json: string | null) =>
  json === null
    ? DEFAULT_RECORDER_PREFERENCES
    : Option.getOrElse(decode(json), () => DEFAULT_RECORDER_PREFERENCES)

export const encodeRecorderPreferences = (settings: RecorderPreferences) =>
  JSON.stringify(settings)

export const nextCountdown = (timer: CountdownSeconds): CountdownSeconds => {
  if (timer === 0) return 3
  if (timer === 3) return 10
  return 0
}

export const otherQuality = (quality: RecorderQuality): RecorderQuality =>
  quality === '1080p' ? '720p' : '1080p'

export const scrollDurationMs = (from: number, to: number, speed: number) =>
  (Math.max(0, to - from) / (speed * PROMPTER_UNITS_PER_SECOND)) * 1000

export const advanceScroll = (
  offset: number,
  elapsedMs: number,
  speed: number,
  distance: number
) =>
  Math.min(
    distance,
    offset + (elapsedMs / 1000) * speed * PROMPTER_UNITS_PER_SECOND
  )
