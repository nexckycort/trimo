import { Option, Schema } from 'effect'
import { type ClipLook, MAX_PRESET_NAME, presetName } from './look-preset.ts'
import { Adjustments } from './look-schema.ts'
import { ADJUSTMENT_KEYS, NEUTRAL_ADJUSTMENTS } from './look.ts'
import { FilterKind } from './project.ts'

export const SHARED_PRESET_VERSION = 1
export const SHARED_PRESET_URL = 'https://trimo.nyv.app/f/'

export type SharedPreset = { name: string } & ClipLook

export type DecodedSharedPreset =
  | { _tag: 'Ok'; preset: SharedPreset }
  | { _tag: 'FromNewerVersion' }
  | { _tag: 'Invalid' }

export const canShareLook = (look: ClipLook) => look.lut === null

export const encodeSharedPreset = (preset: SharedPreset) => {
  if (!canShareLook(preset)) return null
  return Schema.encodeSync(Code)({
    v: SHARED_PRESET_VERSION,
    n: presetName(preset.name),
    f: preset.filter,
    i: preset.filterIntensity,
    a: Object.fromEntries(
      ADJUSTMENT_KEYS.flatMap((key) =>
        preset.adjust[key] === 0 ? [] : [[key, preset.adjust[key]]]
      )
    ),
  })
}

export const decodeSharedPreset = (code: string): DecodedSharedPreset => {
  const version = decodeVersion(code)
  if (Option.isNone(version)) return { _tag: 'Invalid' }
  if (version.value.v > SHARED_PRESET_VERSION)
    return { _tag: 'FromNewerVersion' }
  return Option.match(decodeCode(code), {
    onNone: () => ({ _tag: 'Invalid' }),
    onSome: (payload) =>
      Option.match(
        presetName(payload.n)
          ? decodeAdjustments({ ...NEUTRAL_ADJUSTMENTS, ...payload.a })
          : Option.none(),
        {
          onNone: () => ({ _tag: 'Invalid' }),
          onSome: (adjust) => ({
            _tag: 'Ok',
            preset: {
              name: presetName(payload.n),
              filter: payload.f,
              filterIntensity: payload.i,
              lut: null,
              adjust,
            },
          }),
        }
      ),
  })
}

export const sharedPresetUrl = (code: string) => `${SHARED_PRESET_URL}#${code}`

export const sharedPresetAppUrl = (code: string) => `trimo://filter?d=${code}`

export const sharedPresetCode = (link: string) => {
  const trimmed = link.trim()
  const match = /(?:#|[?&]d=)([\w-]+)\s*$/.exec(trimmed)
  if (match?.[1]) return match[1]
  return /^[\w-]+$/.test(trimmed) ? trimmed : null
}

export const uniquePresetName = (
  taken: readonly { name: string }[],
  name: string
) => {
  const base = presetName(name)
  const names = new Set(taken.map((preset) => preset.name))
  if (!names.has(base)) return base
  const free = Array.from({ length: taken.length + 1 }, (_, index) => {
    const suffix = ` (${index + 2})`
    return `${base.slice(0, MAX_PRESET_NAME - suffix.length)}${suffix}`
  }).find((candidate) => !names.has(candidate))
  return free ?? base
}

const Unit = Schema.Finite.check(Schema.isBetween({ minimum: 0, maximum: 1 }))

const fromCode = <S extends Schema.Top>(payload: S) =>
  Schema.StringFromBase64Url.pipe(
    Schema.decodeTo(Schema.fromJsonString(payload))
  )

const Code = fromCode(
  Schema.Struct({
    v: Schema.Finite,
    n: Schema.String.check(Schema.isMinLength(1)),
    f: Schema.NullOr(FilterKind),
    i: Unit,
    a: Schema.Record(Schema.String, Schema.Finite),
  })
)

const decodeVersion = Schema.decodeUnknownOption(
  fromCode(Schema.Struct({ v: Schema.Finite }))
)
const decodeCode = Schema.decodeUnknownOption(Code)
const decodeAdjustments = Schema.decodeUnknownOption(Adjustments)
