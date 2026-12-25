import robotoLatin from '@fontsource/roboto/files/roboto-latin-700-normal.woff2?url'
import robotoLatinExt from '@fontsource/roboto/files/roboto-latin-ext-700-normal.woff2?url'
import {
  DECORATION_FONT,
  type EngineText,
  type EngineTimeline,
  FONT_CATALOG,
  SYSTEM_FONT,
} from '@trimo/core'
import type { MediaRef } from '../protocol.ts'
import { familyName } from './families.ts'
import { readStored } from './stored.ts'

type FontFile = { url: string; unicodeRange?: string }
type FontTimeline = Pick<EngineTimeline, 'fonts'> & {
  texts: readonly Pick<EngineText, 'font' | 'spans'>[]
}

const SYSTEM_FILES: readonly FontFile[] = [
  {
    url: robotoLatin,
    unicodeRange:
      'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD',
  },
  {
    url: robotoLatinExt,
    unicodeRange:
      'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF',
  },
]

const BUNDLED = new Set([
  ...FONT_CATALOG.map((font) => font.id),
  DECORATION_FONT,
])

export const catalogFontFiles = (id: string): readonly FontFile[] =>
  id === SYSTEM_FONT
    ? SYSTEM_FILES
    : [
        {
          url: new URL(
            `../../../../apps/mobile/modules/trimo-engine/fonts/${id}.ttf`,
            import.meta.url
          ).href,
        },
      ]

export const timelineFontIds = (timeline: FontTimeline) =>
  new Set([
    SYSTEM_FONT,
    ...timeline.texts.flatMap((text) => [
      text.font,
      ...text.spans.flatMap((span) => (span.font ? [span.font] : [])),
    ]),
  ])

export type FontStore = ReturnType<typeof createFontStore>

export const createFontStore = (fonts: FontFaceSet) => {
  const loaded = new Set<string>()
  const pending = new Map<string, Promise<boolean>>()

  const add = (id: string, faces: () => Promise<FontFace[]>) => {
    const current = pending.get(id)
    if (current) return current
    const next = faces()
      .then(
        (all) => {
          all.forEach((face) => fonts.add(face))
          loaded.add(id)
          return true
        },
        () => false
      )
      .finally(() => pending.delete(id))
    pending.set(id, next)
    return next
  }

  return {
    loaded,
    isPending: (id: string) => pending.has(id),
    load(
      timeline: FontTimeline,
      resolve: (uri: string) => MediaRef | undefined = () => undefined
    ) {
      const needed = [...timelineFontIds(timeline)].flatMap((id) => {
        if (loaded.has(id)) return []
        if (BUNDLED.has(id)) return [add(id, () => catalogFaces(id))]
        const uri = timeline.fonts[id]
        return uri ? [add(id, () => importedFace(id, resolve(uri) ?? uri))] : []
      })
      return Promise.all(needed).then((added) => added.includes(true))
    },
  }
}

const catalogFaces = (id: string) =>
  Promise.all(
    catalogFontFiles(id).map((file) =>
      new FontFace(
        familyName(id),
        `url(${JSON.stringify(file.url)})`,
        file.unicodeRange ? { unicodeRange: file.unicodeRange } : {}
      ).load()
    )
  )

const importedFace = async (id: string, media: MediaRef) => [
  await new FontFace(familyName(id), await fontBytes(media)).load(),
]

const fontBytes = async (media: MediaRef) => {
  if (typeof media !== 'string') return media.arrayBuffer()
  const stored = await readStored(media)
  if (stored) return stored.arrayBuffer()
  const response = await fetch(media)
  if (!response.ok) throw new Error(`Could not load a font: ${response.status}`)
  return response.arrayBuffer()
}
