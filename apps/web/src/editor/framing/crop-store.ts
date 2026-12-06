import { createStore, useSelector } from '@tanstack/react-store'
import type { CropRatio } from './framing-math'

export const CROP_TOOL_ID = 'clip.crop'

const cropStore = createStore<{ clipId: string | null; ratio: CropRatio }>({
  clipId: null,
  ratio: 'free',
})

export const useCropRatio = (clipId: string | undefined) =>
  useSelector(cropStore, (state) =>
    state.clipId === clipId ? state.ratio : 'free'
  )

export const cropRatioOf = (clipId: string) =>
  cropStore.state.clipId === clipId ? cropStore.state.ratio : 'free'

export const setCropRatio = (clipId: string, ratio: CropRatio) =>
  cropStore.setState(() => ({ clipId, ratio }))
