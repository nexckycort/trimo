import type { Asset } from '@trimo/core'
import { router } from 'expo-router'

let pending: ((asset: Asset | null) => void) | null = null

export const recordVideo = () =>
  new Promise<Asset | null>((resolve) => {
    pending?.(null)
    pending = resolve
    router.push('/record')
  })

export const finishRecording = (asset: Asset | null) => {
  pending?.(asset)
  pending = null
}
