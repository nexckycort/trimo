import { randomUUID } from 'expo-crypto'
import { File, Paths } from 'expo-file-system'
import { create } from 'zustand'
import {
  addBrandColor,
  type BrandKit,
  decodeBrandKit,
  EMPTY_BRAND_KIT,
  encodeBrandKit,
  rememberColor,
} from './brand-kit'

const brandFile = () => new File(Paths.document, 'brand-kit.json')

const loadBrandKit = () => {
  const file = brandFile()
  return file.exists ? decodeBrandKit(file.textSync()) : EMPTY_BRAND_KIT
}

export const useBrandKit = create<BrandKit>()(loadBrandKit)

export const updateBrandKit = (change: (kit: BrandKit) => BrandKit) => {
  const kit = useBrandKit.getState()
  const next = change(kit)
  if (next === kit) return
  useBrandKit.setState(next, true)
  void brandFile().write(encodeBrandKit(next))
}

export const saveBrandColor = (hex: string) =>
  updateBrandKit((kit) => addBrandColor(kit, randomUUID(), hex))

export const rememberCustomColor = (hex: string) =>
  updateBrandKit((kit) => rememberColor(kit, hex))
