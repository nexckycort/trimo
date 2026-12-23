import {
  activeKit,
  addBrandColor,
  type BrandKit,
  type BrandLibrary,
  type BrandMedia,
  decodeBrandLibrary,
  defaultBrandLibrary,
  encodeBrandLibrary,
  migrateLegacyBrandKit,
  rememberColor,
  toggleBrandFont,
  unusedMediaFiles,
  updateActiveKit,
} from '@trimo/core'
import { Option } from 'effect'
import { randomUUID } from 'expo-crypto'
import { Directory, File, Paths } from 'expo-file-system'
import { create } from 'zustand'
import { strings } from '@/i18n/strings'

const libraryFile = () => new File(Paths.document, 'brand-kits.json')

const legacyFile = () => new File(Paths.document, 'brand-kit.json')

export const brandMediaDir = () => {
  const dir = new Directory(Paths.document, 'brand')
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true })
  return dir
}

const fresh = () =>
  defaultBrandLibrary(randomUUID(), strings.brand.defaultKitName)

const loadBrandLibrary = (): BrandLibrary => {
  const file = libraryFile()
  if (file.exists)
    return Option.getOrElse(decodeBrandLibrary(file.textSync()), fresh)
  const legacy = legacyFile()
  return legacy.exists
    ? migrateLegacyBrandKit(
        legacy.textSync(),
        randomUUID(),
        strings.brand.defaultKitName
      )
    : fresh()
}

export const useBrandLibrary = create<BrandLibrary>()(loadBrandLibrary)

export const useBrandKit = <Selected>(select: (kit: BrandKit) => Selected) =>
  useBrandLibrary((library) => select(activeKit(library)))

export const updateBrandLibrary = (
  change: (library: BrandLibrary) => BrandLibrary
) => {
  const library = useBrandLibrary.getState()
  const next = change(library)
  if (next === library) return
  useBrandLibrary.setState(next, true)
  void libraryFile().write(encodeBrandLibrary(next))
  unusedMediaFiles(library, next)
    .map((name) => new File(brandMediaDir(), name))
    .filter((file) => file.exists)
    .forEach((file) => file.delete())
}

export const updateBrandKit = (change: (kit: BrandKit) => BrandKit) =>
  updateBrandLibrary((library) => updateActiveKit(library, change))

export const forgetBrandFont = (font: string) =>
  updateBrandLibrary((library) =>
    library.kits.some((kit) => kit.fonts.includes(font))
      ? {
          ...library,
          kits: library.kits.map((kit) =>
            kit.fonts.includes(font) ? toggleBrandFont(kit, font) : kit
          ),
        }
      : library
  )

export const saveBrandColor = (hex: string) =>
  updateBrandKit((kit) => addBrandColor(kit, randomUUID(), hex))

export const rememberCustomColor = (hex: string) =>
  updateBrandLibrary((library) => rememberColor(library, hex))

export const brandMediaUri = (media: BrandMedia) =>
  new File(Paths.document, 'brand', media.file).uri
