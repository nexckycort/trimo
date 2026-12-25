import { Option, Schema } from 'effect'
import { editLinkedTexts, placeLinkedTexts } from './caption-group.ts'
import { toggleInFavorites } from './favorites.ts'
import { addProjectFont, isImportedFont } from './font-library.ts'
import { presetName } from './look-preset.ts'
import {
  type Project,
  TextAnimation,
  TextLoop,
  type TextOverlay,
} from './project.ts'
import {
  applyTextBlock,
  isTextBlockApplied,
  type TextBlockOptions,
} from './text-block-template.ts'
import { blockMembers, isInTextBlock } from './text-block.ts'
import { TEXT_DESIGNS, type TextDesign } from './text-designs/index.ts'
import {
  blockLayersOf,
  type PlainTextLayer,
  TextTemplateLayer,
  textTemplateLayerOf,
} from './text-template-layers.ts'
import { TEXT_TEMPLATES, type TextTemplate } from './text-templates.ts'
import { styleText, SYSTEM_FONT, textLoopOf, updateText } from './text.ts'

export const TEXT_TEMPLATE_LIBRARY_VERSION = 2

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

const decodeFile = Schema.decodeUnknownOption(
  Schema.fromJsonString(
    Schema.StructWithRest(Schema.Struct({ version: Schema.Int }), [
      Schema.Record(Schema.String, Schema.Unknown),
    ])
  )
)
const decodeLibrary = Schema.decodeUnknownOption(TextTemplateLibrary)

type LibraryFile = { readonly version: number; readonly [key: string]: unknown }

const MIGRATIONS: Readonly<Record<number, (file: LibraryFile) => LibraryFile>> =
  {
    1: (file) => ({ ...file, version: 2 }),
  }

const migrated = (file: LibraryFile): LibraryFile => {
  const migrate = MIGRATIONS[file.version]
  return migrate ? migrated(migrate(file)) : file
}

export const decodeTextTemplateLibrary = (
  json: string
): DecodedTextTemplateLibrary => {
  const file = decodeFile(json)
  if (Option.isNone(file)) return { _tag: 'Corrupt' }
  if (file.value.version > TEXT_TEMPLATE_LIBRARY_VERSION)
    return { _tag: 'FromNewerVersion' }
  return Option.match(decodeLibrary(migrated(file.value)), {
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

export const favoriteTextLooks = (
  favorites: readonly string[]
): (TextTemplate | TextDesign)[] =>
  favorites.flatMap(
    (id) =>
      TEXT_TEMPLATES.find((template) => template.id === id) ??
      TEXT_DESIGNS.find((design) => design.id === id) ??
      []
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

export const applySavedTextTemplate = (
  project: Project,
  textId: string,
  template: Pick<SavedTextTemplate, 'layers'>,
  options: TextBlockOptions
): Project => {
  const text = project.texts.find((candidate) => candidate.id === textId)
  if (!text) return project
  const layer = template.layers[0]
  if (layer.kind !== 'text')
    return applyTextBlock(
      project,
      textId,
      blockLayersOf(template.layers),
      options
    )
  const imported = options.fonts?.find((font) => font.id === layer.font)
  const base = imported ? addProjectFont(project, imported) : project
  const font =
    isImportedFont(layer.font) && !base.fonts?.[layer.font]
      ? SYSTEM_FONT
      : layer.font
  const styled = editLinkedTexts(base, textId, (next, id) =>
    applyLayerLook(next, id, { ...layer, font })
  )
  if (isInTextBlock(text)) return styled
  return placeLinkedTexts(styled, textId, options.timeUs, {
    size: layer.size,
    rotation: layer.rotation,
  })
}

const applyLayerLook = (
  project: Project,
  textId: string,
  layer: PlainTextLayer
) =>
  updateText(
    styleText(project, textId, {
      font: layer.font,
      color: layer.color,
      background: layer.background,
      box: layer.box ?? null,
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
  texts: readonly TextOverlay[],
  textId: string,
  template: Pick<SavedTextTemplate, 'layers'>
) => {
  const layer = template.layers[0]
  if (layer.kind !== 'text')
    return isTextBlockApplied(
      blockMembers(texts, textId),
      blockLayersOf(template.layers)
    )
  const text = texts.find((candidate) => candidate.id === textId)
  if (!text) return false
  const applied = textTemplateLayerOf(text, text.startUs)
  return sameLayer(
    isInTextBlock(text)
      ? { ...applied, size: layer.size, rotation: layer.rotation }
      : applied,
    layer
  )
}
