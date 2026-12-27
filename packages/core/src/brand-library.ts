import { Option, Schema } from 'effect'
import { BrandKit, emptyBrandKit, HexColor } from './brand-kit.ts'

const BRAND_LIBRARY_VERSION = 2

const BrandLibrary = Schema.Struct({
  version: Schema.Literal(BRAND_LIBRARY_VERSION),
  activeId: Schema.String,
  kits: Schema.Array(BrandKit).check(Schema.isMinLength(1)),
  recent: Schema.Array(HexColor),
})

const LegacyBrandKit = Schema.Struct({
  colors: BrandKit.fields.colors,
  fonts: BrandKit.fields.fonts,
  recent: Schema.Array(HexColor),
})

export type BrandLibrary = typeof BrandLibrary.Type

export const defaultBrandLibrary = (
  kitId: string,
  name: string
): BrandLibrary => ({
  version: BRAND_LIBRARY_VERSION,
  activeId: kitId,
  kits: [emptyBrandKit(kitId, name)],
  recent: [],
})

export const decodeBrandLibrary = Schema.decodeUnknownOption(
  Schema.fromJsonString(BrandLibrary)
)
const decodeLegacy = Schema.decodeUnknownOption(
  Schema.fromJsonString(LegacyBrandKit)
)

export const migrateLegacyBrandKit = (
  json: string,
  kitId: string,
  name: string
): BrandLibrary =>
  Option.match(decodeLegacy(json), {
    onNone: () => defaultBrandLibrary(kitId, name),
    onSome: (legacy) => ({
      version: BRAND_LIBRARY_VERSION,
      activeId: kitId,
      kits: [
        {
          ...emptyBrandKit(kitId, name),
          colors: legacy.colors,
          fonts: legacy.fonts,
        },
      ],
      recent: legacy.recent,
    }),
  })

export const encodeBrandLibrary = (library: BrandLibrary) =>
  JSON.stringify(library)

const NO_KIT = emptyBrandKit('', '')

export const activeKit = (library: BrandLibrary) =>
  library.kits.find((kit) => kit.id === library.activeId) ??
  library.kits[0] ??
  NO_KIT

export const updateActiveKit = (
  library: BrandLibrary,
  change: (kit: BrandKit) => BrandKit
) => updateKit(library, activeKit(library).id, change)

export const updateKit = (
  library: BrandLibrary,
  kitId: string,
  change: (kit: BrandKit) => BrandKit
) => {
  const kit = library.kits.find((candidate) => candidate.id === kitId)
  if (!kit) return library
  const next = change(kit)
  if (next === kit) return library
  return {
    ...library,
    kits: library.kits.map((candidate) =>
      candidate.id === kitId ? next : candidate
    ),
  }
}

export const setActiveKit = (library: BrandLibrary, kitId: string) =>
  library.activeId === kitId || !library.kits.some((kit) => kit.id === kitId)
    ? library
    : { ...library, activeId: kitId }

export const createKit = (
  library: BrandLibrary,
  kitId: string,
  name: string
) =>
  name.trim()
    ? {
        ...library,
        activeId: kitId,
        kits: [...library.kits, emptyBrandKit(kitId, name)],
      }
    : library

export const renameKit = (
  library: BrandLibrary,
  kitId: string,
  name: string
) =>
  name.trim()
    ? updateKit(library, kitId, (kit) =>
        kit.name === name.trim() ? kit : { ...kit, name: name.trim() }
      )
    : library

export const duplicateKit = (
  library: BrandLibrary,
  sourceId: string,
  kitId: string,
  name: string
) => {
  const source = library.kits.find((kit) => kit.id === sourceId)
  if (!source) return library
  return {
    ...library,
    activeId: kitId,
    kits: [...library.kits, { ...source, id: kitId, name: name.trim() }],
  }
}

export const deleteKit = (library: BrandLibrary, kitId: string) => {
  const kits = library.kits.filter((kit) => kit.id !== kitId)
  const [first] = kits
  if (!first || kits.length === library.kits.length) return library
  return {
    ...library,
    kits,
    activeId: library.activeId === kitId ? first.id : library.activeId,
  }
}

export const unusedMediaFiles = (before: BrandLibrary, after: BrandLibrary) => {
  const kept = new Set(
    after.kits.flatMap((kit) => kit.media.map((media) => media.file))
  )
  return [
    ...new Set(
      before.kits.flatMap((kit) => kit.media.map((media) => media.file))
    ),
  ].filter((file) => !kept.has(file))
}

const decodeVersion = Schema.decodeUnknownOption(
  Schema.fromJsonString(Schema.Struct({ version: Schema.Int }))
)

export const readBrandLibrary = (json: string) => {
  const decoded = decodeBrandLibrary(json)
  if (Option.isSome(decoded))
    return { _tag: 'Ok', library: decoded.value } as const
  const version = decodeVersion(json)
  return Option.isSome(version) && version.value.version > BRAND_LIBRARY_VERSION
    ? ({ _tag: 'FromNewerVersion' } as const)
    : ({ _tag: 'Corrupt' } as const)
}
