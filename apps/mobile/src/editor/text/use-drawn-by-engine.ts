import type { TextOverlay } from '@trimo/core'
import { useEffect } from 'react'
import { useSharedValue } from 'react-native-reanimated'
import { afterPreviewSync } from '../preview-sync-store'
import { useEngineDraws } from './engine-text-store'

export const useDrawnByEngine = (
  texts: readonly TextOverlay[],
  isPlaying: boolean,
  selected: boolean
) => {
  const engineDraws = useEngineDraws(texts, isPlaying)
  const drawn = useSharedValue(false)
  useEffect(() => {
    if (!selected) return undefined
    if (engineDraws) return afterPreviewSync(() => drawn.set(true))
    drawn.set(false)
    return undefined
  }, [drawn, engineDraws, selected])
  return drawn
}
