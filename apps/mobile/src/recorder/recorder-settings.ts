import { Option, Schema } from 'effect'

const Prompter = Schema.Struct({
  visible: Schema.Boolean,
  script: Schema.String,
  speed: Schema.Finite.check(Schema.isBetween({ minimum: 0.5, maximum: 3 })),
  fontSize: Schema.Finite.check(Schema.isBetween({ minimum: 18, maximum: 48 })),
  mirror: Schema.Boolean,
})

const RecorderSettings = Schema.Struct({
  facing: Schema.Literals(['front', 'back']),
  quality: Schema.Literals(['1080p', '720p']),
  grid: Schema.Boolean,
  timer: Schema.Literals([0, 3, 10]),
  prompter: Prompter,
})

export type RecorderSettings = typeof RecorderSettings.Type

export type CountdownSeconds = RecorderSettings['timer']

export const DEFAULT_SETTINGS: RecorderSettings = {
  facing: 'front',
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

const decode = Schema.decodeUnknownOption(
  Schema.fromJsonString(RecorderSettings)
)

export const decodeSettings = (json: string) =>
  Option.getOrElse(decode(json), () => DEFAULT_SETTINGS)

export const encodeSettings = (settings: RecorderSettings) =>
  JSON.stringify(settings)
