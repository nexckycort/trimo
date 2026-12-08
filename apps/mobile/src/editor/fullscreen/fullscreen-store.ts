import { create } from 'zustand'

const useFullscreenStore = create<{ fullscreen: boolean }>()(() => ({
  fullscreen: false,
}))

export const usePreviewFullscreen = () =>
  useFullscreenStore((state) => state.fullscreen)

export const setPreviewFullscreen = (fullscreen: boolean) =>
  useFullscreenStore.setState({ fullscreen })
