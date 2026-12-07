import type { ClipLook, FilterKind } from '@trimo/core'

export type PresetThumb =
  | { kind: 'filter'; filter: FilterKind }
  | { kind: 'lut' }
  | { kind: 'adjust' }

export const presetThumb = (look: ClipLook): PresetThumb => {
  if (look.filter) return { kind: 'filter', filter: look.filter }
  if (look.lut) return { kind: 'lut' }
  return { kind: 'adjust' }
}
