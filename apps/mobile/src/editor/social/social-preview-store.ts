import { create } from 'zustand'

export const SOCIAL_LAYOUTS = ['tiktok', 'reels', 'shorts'] as const

export type SocialLayout = (typeof SOCIAL_LAYOUTS)[number]

export const useSocialPreview = create<{
  layout: SocialLayout | null
  setLayout: (layout: SocialLayout | null) => void
}>()((set) => ({
  layout: null,
  setLayout: (layout) => set({ layout }),
}))
