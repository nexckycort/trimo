import { isGalleryUri, type Project } from '@trimo/core'
import { Asset } from 'expo-asset'
import { useEffect } from 'react'
import { AppState } from 'react-native'
import { TrimoEngine } from 'trimo-engine'
import { create } from 'zustand'
import { reportAndReturn } from '@/lib/nexo'
import { latestMediaCheck } from './media-refresh'
import { useProxies } from './proxy-store'
import { unavailableAssets } from './without-missing'

const BLANK = require('../../assets/images/missing-media.png')

const useMissing = create<{
  uris: readonly string[]
  blankUri: string
}>()(() => ({ uris: [], blankUri: '' }))

export const useMissingMedia = (project: Project) => {
  const assets = project.assets
  useEffect(() => {
    void refreshMissingMedia(assets)
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refreshMissingMedia(assets)
    })
    return () => subscription.remove()
  }, [assets])
  return useMissing()
}

export const useUnavailableAssets = (assets: Project['assets']) =>
  unavailableAssets(
    assets,
    useMissing((state) => state.uris),
    useProxies((state) => state.uris)
  )

export const useIsMissing = (uri: string | undefined) =>
  useMissing((state) => uri !== undefined && state.uris.includes(uri))

const beginCheck = latestMediaCheck()

export const refreshMissingMedia = async (assets: Project['assets']) => {
  const current = beginCheck()
  const gallery = Object.values(assets)
    .map((asset) => asset.uri)
    .filter(isGalleryUri)
  const uris =
    gallery.length === 0
      ? []
      : await TrimoEngine.unreadableMedia(gallery).catch(
          reportAndReturn('missing-media', [])
        )
  if (!current()) return uris
  const previous = useMissing.getState()
  const blankUri =
    uris.length > 0 ? previous.blankUri || (await loadBlank()) : ''
  if (
    current() &&
    (blankUri !== previous.blankUri ||
      uris.length !== previous.uris.length ||
      uris.some((uri, index) => uri !== previous.uris[index]))
  )
    useMissing.setState({ uris, blankUri })
  return uris
}

const loadBlank = () =>
  Asset.fromModule(BLANK)
    .downloadAsync()
    .then((asset) => asset.localUri ?? '')
    .catch(reportAndReturn('missing-media', ''))
