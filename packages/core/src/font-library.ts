import { Option, Schema } from 'effect'
import { parseFont } from './font-file.ts'
import { ImportedFont, type Project } from './project.ts'

const FONT_ID = 'imported-'
const MAX_NAME = 40

const FontLibrary = Schema.Struct({
  version: Schema.Literal(1),
  fonts: Schema.Array(ImportedFont),
})

const decode = Schema.decodeUnknownOption(Schema.fromJsonString(FontLibrary))

export type FontImport =
  | { _tag: 'Invalid' }
  | { _tag: 'Duplicate'; font: ImportedFont }
  | { _tag: 'New'; font: ImportedFont; fileName: string }

export const decodeFontLibrary = (json: string): readonly ImportedFont[] =>
  Option.match(decode(json), {
    onNone: () => [],
    onSome: (library) => library.fonts,
  })

export const encodeFontLibrary = (fonts: readonly ImportedFont[]) =>
  JSON.stringify({ version: 1, fonts } satisfies typeof FontLibrary.Type)

export const planFontImport = (
  fonts: readonly ImportedFont[],
  picked: { bytes: Uint8Array; hash: string; fileName: string },
  uriOf: (fileName: string) => string
): FontImport => {
  const parsed = parseFont(picked.bytes)
  if (parsed._tag === 'Invalid') return parsed
  const id = `${FONT_ID}${picked.hash.slice(0, 32)}`
  const existing = fonts.find((font) => font.id === id)
  if (existing) return { _tag: 'Duplicate', font: existing }
  const fileName = `${id}.${parsed.format}`
  return {
    _tag: 'New',
    fileName,
    font: {
      id,
      name: (parsed.name ?? picked.fileName.replace(/\.(ttf|otf)$/i, '')).slice(
        0,
        MAX_NAME
      ),
      uri: uriOf(fileName),
    },
  }
}

export const isImportedFont = (id: string) => id.startsWith(FONT_ID)

export const addProjectFont = (
  project: Project,
  font: ImportedFont
): Project =>
  project.fonts?.[font.id]
    ? project
    : { ...project, fonts: { ...project.fonts, [font.id]: font } }

export const usedFonts = (
  project: Pick<Project, 'texts' | 'fonts'>
): ImportedFont[] => {
  const fonts = project.fonts
  if (!fonts) return []
  const used = new Set(
    project.texts.flatMap((text) => [
      text.font,
      ...(text.spans ?? []).flatMap((span) => (span.font ? [span.font] : [])),
    ])
  )
  return Object.values(fonts).filter((font) => used.has(font.id))
}

export const mergeFonts = (
  library: readonly ImportedFont[],
  others: readonly ImportedFont[]
): readonly ImportedFont[] => {
  const known = new Set(library.map((font) => font.id))
  return [...library, ...others.filter((font) => !known.has(font.id))]
}
