import {
  activeKit,
  addBrandColor,
  type BrandKit,
  type BrandLibrary,
  type BrandMedia,
  defaultBrandLibrary,
  readBrandLibrary,
  encodeBrandLibrary,
  migrateLegacyBrandKit,
  rememberColor,
  forgetBrandFont,
  updateActiveKit,
} from '@trimo/core'
import { randomUUID } from 'expo-crypto'
import { File, Paths } from 'expo-file-system'
import { create } from 'zustand'
import { toast } from '@/components/ui/toast-store'
import { strings } from '@/i18n/strings'
import { libraryDir } from '@/lib/library'
import { reportError } from '@/lib/nexo'
import { createBrandWriter } from './brand-persistence'

const libraryFile = () => new File(Paths.document, 'brand-kits.json')

const legacyFile = () => new File(Paths.document, 'brand-kit.json')

export const brandMediaDir = () => libraryDir('brand')

const fresh = () =>
  defaultBrandLibrary(randomUUID(), strings.brand.defaultKitName)

const loadBrandLibrary = () => {
  try {
    const file = libraryFile()
    if (file.exists) return readBrandLibrary(file.textSync())
    const legacy = legacyFile()
    return {
      _tag: 'Ok',
      library: legacy.exists
        ? migrateLegacyBrandKit(
            legacy.textSync(),
            randomUUID(),
            strings.brand.defaultKitName
          )
        : fresh(),
    } as const
  } catch (error) {
    reportError(error, { area: 'brand-load' })
    return { _tag: 'Corrupt' } as const
  }
}

const loaded = loadBrandLibrary()
export const brandLoadError =
  loaded._tag === 'Ok'
    ? null
    : loaded._tag === 'FromNewerVersion'
      ? strings.brand.fromNewerVersion
      : strings.brand.corrupt
export const useBrandLibrary = create<BrandLibrary>()(() =>
  loaded._tag === 'Ok' ? loaded.library : fresh()
)

export const useBrandKit = <Selected>(select: (kit: BrandKit) => Selected) =>
  useBrandLibrary((library) => select(activeKit(library)))

const save = createBrandWriter(
  useBrandLibrary.getState,
  async (library) => {
    const temp = new File(Paths.document, 'brand-kits.json.tmp')
    await temp.write(encodeBrandLibrary(library))
    await temp.move(libraryFile(), { overwrite: true })
  },
  (library) => useBrandLibrary.setState(library, true),
  (name) => {
    const file = new File(brandMediaDir(), name)
    if (file.exists) file.delete()
  },
  (error) => {
    reportError(error, { area: 'brand-save' })
    toast(strings.brand.saveFailed)
  }
)

const persistBrandLibrary = (
  change: (library: BrandLibrary) => BrandLibrary
) => {
  if (brandLoadError) {
    toast(brandLoadError)
    return Promise.resolve(false)
  }
  return save(change)
}

export const updateBrandLibrary = (
  change: (library: BrandLibrary) => BrandLibrary
) => {
  void persistBrandLibrary(change)
}

export const persistBrandKit = (change: (kit: BrandKit) => BrandKit) =>
  persistBrandLibrary((library) => updateActiveKit(library, change))

export const updateBrandKit = (change: (kit: BrandKit) => BrandKit) => {
  void persistBrandKit(change)
}

export const removeBrandFont = (font: string) =>
  updateBrandLibrary((library) => forgetBrandFont(library, font))

export const saveBrandColor = (hex: string) =>
  updateBrandKit((kit) => addBrandColor(kit, randomUUID(), hex))

export const rememberCustomColor = (hex: string) =>
  updateBrandLibrary((library) => rememberColor(library, hex))

export const brandMediaUri = (media: BrandMedia) =>
  new File(Paths.document, 'brand', media.file).uri
