import { isGalleryUri, type Project } from '@trimo/core'
import { useEffect } from 'react'
import { AppState } from 'react-native'
import { TrimoEngine } from 'trimo-engine'
import { create } from 'zustand'
import { reportAndReturn } from '@/lib/nexo'

const useMissing = create<{ uris: readonly string[] }>()(() => ({ uris: [] }))

export const useMissingMedia = (project: Project) => {
  const assets = project.assets
  useEffect(() => {
    void refreshMissingMedia(assets)
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refreshMissingMedia(assets)
    })
    return () => subscription.remove()
  }, [assets])
  return useMissing((state) => state.uris)
}

export const refreshMissingMedia = async (assets: Project['assets']) => {
  const gallery = Object.values(assets)
    .map((asset) => asset.uri)
    .filter(isGalleryUri)
  const uris =
    gallery.length === 0
      ? []
      : ((await TrimoEngine.unreadableMedia?.(gallery).catch(
          reportAndReturn('missing-media', [])
        )) ?? [])
  if (uris.join() !== useMissing.getState().uris.join())
    useMissing.setState({ uris })
  return uris
}
