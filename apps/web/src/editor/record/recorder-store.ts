import { createStore, useSelector } from '@tanstack/react-store'
import type { Asset } from '@trimo/core'

const recorderStore = createStore<{
  resolve: ((asset: Asset | null) => void) | null
}>({ resolve: null })

export const recordVideo = () =>
  new Promise<Asset | null>((resolve) => {
    recorderStore.state.resolve?.(null)
    recorderStore.setState(() => ({ resolve }))
  })

export const finishRecording = (asset: Asset | null) => {
  recorderStore.state.resolve?.(asset)
  recorderStore.setState(() => ({ resolve: null }))
}

export const useRecorderOpen = () =>
  useSelector(recorderStore, (state) => state.resolve !== null)
