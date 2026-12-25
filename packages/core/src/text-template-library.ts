import { Option, Schema } from 'effect'
import { editLinkedTexts, placeLinkedTexts } from './caption-group.ts'
import { toggleInFavorites } from './favorites.ts'
import { addProjectFont, isImportedFont } from './font-library.ts'
import { evaluateTextPlacement } from './keyframes.ts'
import { presetName } from './look-preset.ts'
import {
  type ImportedFont,
  type Project,
  TextAnimation,
  TextLoop,
  TextOverlay,
} from './project.ts'
import { TEXT_TEMPLATES, type TextTemplate } from './text-templates.ts'
import {
  styleText,
  SYSTEM_FONT,
  textLoopOf,
  textRotationOf,
  updateText,
} from './text.ts'

export const TEXT_TEMPLATE_LIBRARY_VERSION = 1

const TextTemplateLayer = Schema.Struct({
  kind: Schema.Literal('text'),
  font: TextOverlay.fields.font,
  color: TextOverlay.fields.color,
  background: TextOverlay.fields.background,
  stroke: TextOverlay.fields.stroke,
  shadow: TextOverlay.fields.shadow,
  align: TextOverlay.fields.align,
  size: TextOverlay.fields.size,
  rotation: Schema.Finite.check(
    Schema.isBetween({ minimum: -180, maximum: 180 })
  ),
  animIn: TextAnimation,
  animOut: TextAnimation,
  animLoop: TextLoop,
})
export type TextTemplateLayer = typeof TextTemplateLayer.Type

const SavedTextTemplate = Schema.Struct({
  id: Schema.String,
  name: Schema.String.check(Schema.isMinLength(1)),
  createdAt: Schema.Int,
  layers: Schema.NonEmptyArray(TextTemplateLayer),
})
export type SavedTextTemplate = typeof SavedTextTemplate.Type

const TextTemplateLibrary = Schema.Struct({
  version: Schema.Literal(TEXT_TEMPLATE_LIBRARY_VERSION),
  favorites: Schema.Array(Schema.String),
  templates: Schema.Array(SavedTextTemplate),
})
export type TextTemplateLibrary = typeof TextTemplateLibrary.Type

export type DecodedTextTemplateLibrary =
  | { _tag: 'Ok'; library: TextTemplateLibrary }
  | { _tag: 'Corrupt' }
  | { _tag: 'FromNewerVersion' }

export const EMPTY_TEXT_TEMPLATE_LIBRARY: TextTemplateLibrary = {
  version: TEXT_TEMPLATE_LIBRARY_VERSION,
  favorites: [],
  templates: [],
}

const decodeVersion = Schema.decodeUnknownOption(
  Schema.fromJsonString(Schema.Struct({ version: Schema.Int }))
)
const decodeLibrary = Schema.decodeUnknownOption(
  Schema.fromJsonString(TextTemplateLibrary)
)

export const decodeTextTemplateLibrary = (
  json: string
): DecodedTextTemplateLibrary => {
  const file = decodeVersion(json)
  if (Option.isSome(file) && file.value.version > TEXT_TEMPLATE_LIBRARY_VERSION)
    return { _tag: 'FromNewerVersion' }
  return Option.match(decodeLibrary(json), {
    onNone: () => ({ _tag: 'Corrupt' }),
    onSome: (library) => ({ _tag: 'Ok', library }),
  })
}

export const encodeTextTemplateLibrary = (library: TextTemplateLibrary) =>
  JSON.stringify(library)

export const toggleFavoriteTextTemplate = (
  library: TextTemplateLibrary,
  templateId: string
): TextTemplateLibrary => ({
  ...library,
  favorites: toggleInFavorites(library.favorites, templateId),
})

export const favoriteTextTemplates = (
  favorites: readonly string[]
): TextTemplate[] =>
  favorites.flatMap(
    (id) => TEXT_TEMPLATES.find((template) => template.id === id) ?? []
  )

export const saveTextTemplate = (
  library: TextTemplateLibrary,
  template: SavedTextTemplate
): TextTemplateLibrary => {
  const name = presetName(template.name)
  if (!name) return library
  return {
    ...library,
    templates: [{ ...template, name }, ...library.templates],
  }
}

export const renameTextTemplate = (
  library: TextTemplateLibrary,
  id: string,
  name: string
): TextTemplateLibrary =>
  presetName(name)
    ? {
        ...library,
        templates: library.templates.map((template) =>
          template.id === id
            ? { ...template, name: presetName(name) }
            : template
        ),
      }
    : library

export const deleteTextTemplate = (
  library: TextTemplateLibrary,
  id: string
): TextTemplateLibrary => ({
  ...library,
  templates: library.templates.filter((template) => template.id !== id),
})

export const textTemplateLayerOf = (
  text: TextOverlay,
  timeUs: number
): TextTemplateLayer => ({
  kind: 'text',
  font: text.font,
  color: text.color,
  background: text.background,
  stroke: text.stroke,
  shadow: text.shadow,
  align: text.align,
  size: evaluateTextPlacement(text, timeUs).size,
  rotation: textRotationOf(text),
  animIn: text.animIn,
  animOut: text.animOut,
  animLoop: textLoopOf(text),
})

export const applySavedTextTemplate = (
  project: Project,
  textId: string,
  template: SavedTextTemplate,
  timeUs: number,
  fonts: readonly ImportedFont[]
): Project => {
  if (!project.texts.some((text) => text.id === textId)) return project
  const layer = template.layers[0]
  const imported = fonts.find((font) => font.id === layer.font)
  const base = imported ? addProjectFont(project, imported) : project
  const font =
    isImportedFont(layer.font) && !base.fonts?.[layer.font]
      ? SYSTEM_FONT
      : layer.font
  return placeLinkedTexts(
    editLinkedTexts(base, textId, (next, id) =>
      applyLayerLook(next, id, { ...layer, font })
    ),
    textId,
    timeUs,
    { size: layer.size, rotation: layer.rotation }
  )
}

const applyLayerLook = (
  project: Project,
  textId: string,
  layer: TextTemplateLayer
) =>
  updateText(
    styleText(project, textId, {
      font: layer.font,
      color: layer.color,
      background: layer.background,
      stroke: layer.stroke,
      shadow: layer.shadow,
      align: layer.align,
    }),
    textId,
    (text) => ({
      ...text,
      animIn: sameAnimation(text.animIn, layer.animIn)
        ? text.animIn
        : layer.animIn,
      animOut: sameAnimation(text.animOut, layer.animOut)
        ? text.animOut
        : layer.animOut,
      ...(sameLoop(textLoopOf(text), layer.animLoop)
        ? {}
        : { animLoop: layer.animLoop }),
    })
  )

const sameAnimation = Schema.toEquivalence(TextAnimation)
const sameLoop = Schema.toEquivalence(TextLoop)
const sameLayer = Schema.toEquivalence(TextTemplateLayer)

export const isSavedTextTemplateApplied = (
  text: TextOverlay,
  template: SavedTextTemplate
) => sameLayer(textTemplateLayerOf(text, text.startUs), template.layers[0])
