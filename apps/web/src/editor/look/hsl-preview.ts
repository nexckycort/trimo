import { createStore } from '@tanstack/react-store'
import type { Clip, Lut } from '@trimo/core'

export type ColorPreview = {
  clip: Clip
  lut: Lut
  file: Blob
  supersededLutId: string | null
}
export const colorPreview = createStore<ColorPreview | null>(null)
