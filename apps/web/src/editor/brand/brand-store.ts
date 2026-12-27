import { createStore, useSelector } from '@tanstack/react-store'
import {
  activeKit,
  addBrandColor,
  type BrandKit,
  type BrandLibrary,
  readBrandLibrary,
  defaultBrandLibrary,
  encodeBrandLibrary,
  rememberColor,
  unusedMediaFiles,
  updateActiveKit,
} from '@trimo/core'
import { useEffect } from 'react'
import { toast } from 'sonner'
import { strings } from '@/i18n/strings'
import { readText, removeFile, writeText } from '@/storage/opfs'

const PATH = 'brand-kits.json'
const initial = defaultBrandLibrary(
  crypto.randomUUID(),
  strings.brand.defaultKitName
)
const store = createStore(initial)

const readLibrary = async () => {
  const json = await readText(PATH)
  if (json === null) return initial
  const decoded = readBrandLibrary(json)
  if (decoded._tag === 'Ok') return decoded.library
  toast.error(
    decoded._tag === 'FromNewerVersion'
      ? strings.brand.fromNewerVersion
      : strings.brand.corrupt
  )
  return null
}

export const brandMediaPath = (file: string) => `brand/${file}`

let loaded: Promise<unknown> | undefined

export function useBrandLibrary<T>(select: (library: BrandLibrary) => T) {
  useEffect(() => {
    loaded ??= navigator.locks
      .request(PATH, async () => {
        const library = await readLibrary()
        if (library) store.setState(() => library)
      })
      .catch(() => {
        loaded = undefined
        toast.error(strings.webBrand.failed)
      })
  }, [])
  return useSelector(store, select)
}

export const useBrandKit = <T>(select: (kit: BrandKit) => T) =>
  useBrandLibrary((library) => select(activeKit(library)))

const colorsOf = (kit: BrandKit) => kit.colors
const fontsOf = (kit: BrandKit) => kit.fonts

export const useBrandColors = () => useBrandKit(colorsOf)
export const useBrandFonts = () => useBrandKit(fontsOf)

export const updateBrandLibrary = (
  change: (library: BrandLibrary) => BrandLibrary | Promise<BrandLibrary>
) =>
  navigator.locks
    .request(PATH, async () => {
      const library = await readLibrary()
      if (!library) return false
      const next = await change(library)
      if (next !== library) await writeText(PATH, encodeBrandLibrary(next))
      store.setState(() => next)
      await Promise.allSettled(
        unusedMediaFiles(library, next).map((file) =>
          removeFile(brandMediaPath(file))
        )
      )
      return true
    })
    .catch(() => {
      toast.error(strings.webBrand.failed)
      return false
    })

export const updateBrandKit = (change: (kit: BrandKit) => BrandKit) =>
  updateBrandLibrary((library) => updateActiveKit(library, change))

export const saveBrandColor = (hex: string) =>
  updateBrandKit((kit) => addBrandColor(kit, crypto.randomUUID(), hex))

export const rememberCustomColor = (hex: string) =>
  updateBrandLibrary((library) => rememberColor(library, hex))
