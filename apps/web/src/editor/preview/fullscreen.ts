import { useSyncExternalStore } from 'react'

const stage = { element: null as HTMLElement | null }

export const mountFullscreenStage = (element: HTMLElement) => {
  stage.element = element
  return () => {
    if (stage.element === element) stage.element = null
  }
}

export const isPreviewFullscreen = () =>
  stage.element !== null && document.fullscreenElement === stage.element

export const togglePreviewFullscreen = () =>
  void (isPreviewFullscreen()
    ? document.exitFullscreen()
    : stage.element?.requestFullscreen())

const onFullscreenChange = (notify: () => void) => {
  document.addEventListener('fullscreenchange', notify)
  return () => document.removeEventListener('fullscreenchange', notify)
}

export const usePreviewFullscreen = () =>
  useSyncExternalStore(onFullscreenChange, isPreviewFullscreen)
