import { create } from 'zustand'

const useLiftStore = create<{ overlayId: string | null }>()(() => ({
  overlayId: null,
}))

export const useLiftedOverlayId = () => useLiftStore((state) => state.overlayId)

export const liftOverlay = (overlayId: string) =>
  useLiftStore.setState({ overlayId })

export const dropOverlay = (overlayId: string) =>
  useLiftStore.setState((state) =>
    state.overlayId === overlayId ? { overlayId: null } : state
  )
