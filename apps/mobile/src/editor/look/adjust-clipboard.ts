import type { Adjustments } from '@trimo/core'
import { create } from 'zustand'

export const useAdjustClipboard = create<{ copied: Adjustments | null }>()(
  () => ({ copied: null })
)
