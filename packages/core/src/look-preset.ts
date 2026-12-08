import { Option, Schema } from 'effect'
import { filterIntensityOf, setClipFilterIntensity } from './filters.ts'
import { Adjustments, Lut } from './look-schema.ts'
import {
  addLut,
  adjustmentsOf,
  chooseClipFilter,
  chooseClipLut,
  setAdjustments,
} from './look.ts'
import { type Clip, FilterKind, type Project } from './project.ts'

const Unit = Schema.Finite.check(Schema.isBetween({ minimum: 0, maximum: 1 }))

export const ClipLook = Schema.Struct({
  filter: Schema.NullOr(FilterKind),
  filterIntensity: Unit,
  lut: Schema.NullOr(Schema.Struct({ lut: Lut, intensity: Unit })),
  adjust: Adjustments,
})
export type ClipLook = typeof ClipLook.Type

export const LookPreset = Schema.Struct({
  id: Schema.String,
  name: Schema.String.check(Schema.isMinLength(1)),
  ...ClipLook.fields,
})
export type LookPreset = typeof LookPreset.Type

export const MAX_PRESET_NAME = 40

export const clipLookOf = (clip: Clip, luts: Project['luts']): ClipLook => {
  const lut = clip.lut ? luts?.[clip.lut.lutId] : undefined
  return {
    filter: lut ? null : clip.filter,
    filterIntensity: filterIntensityOf(clip),
    lut: lut && clip.lut ? { lut, intensity: clip.lut.intensity } : null,
    adjust: adjustmentsOf(clip),
  }
}

export const applyClipLook = (
  project: Project,
  clipId: string,
  look: ClipLook
): Project => {
  const graded = look.lut
    ? chooseClipLut(addLut(project, look.lut.lut), clipId, {
        lutId: look.lut.lut.id,
        intensity: look.lut.intensity,
      })
    : setClipFilterIntensity(
        chooseClipFilter(project, clipId, look.filter),
        clipId,
        look.filterIntensity
      )
  return setAdjustments(graded, { kind: 'clip', id: clipId }, look.adjust)
}

export const presetName = (name: string) =>
  name.trim().slice(0, MAX_PRESET_NAME)

export const addLookPreset = (
  presets: readonly LookPreset[],
  preset: LookPreset
): LookPreset[] =>
  presetName(preset.name)
    ? [{ ...preset, name: presetName(preset.name) }, ...presets]
    : [...presets]

export const renameLookPreset = (
  presets: readonly LookPreset[],
  id: string,
  name: string
): LookPreset[] =>
  presets.map((preset) =>
    preset.id === id && presetName(name)
      ? { ...preset, name: presetName(name) }
      : preset
  )

export const deleteLookPreset = (
  presets: readonly LookPreset[],
  id: string
): LookPreset[] => presets.filter((preset) => preset.id !== id)

const decodeSaved = Schema.decodeUnknownOption(
  Schema.fromJsonString(
    Schema.Struct({ presets: Schema.Array(Schema.Unknown) })
  )
)
const decodePreset = Schema.decodeUnknownOption(LookPreset)

export const decodeLookPresets = (json: string): LookPreset[] =>
  Option.match(decodeSaved(json), {
    onNone: () => [],
    onSome: (saved) =>
      saved.presets.flatMap((entry) => Option.toArray(decodePreset(entry))),
  })

export const encodeLookPresets = (presets: readonly LookPreset[]) =>
  JSON.stringify({ presets })
