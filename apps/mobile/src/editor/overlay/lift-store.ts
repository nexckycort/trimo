import { create } from 'zustand'

const useLiftStore = create<{ overlayId: string | null }>()(() => ({
  overlayId: null,
}))

export const useLiftedOverlayId = () => useLiftStore((state) => state.overlayId)

export const liftOverlay = (overlayId: string | null) =>
  useLiftStore.setState({ overlayId })
