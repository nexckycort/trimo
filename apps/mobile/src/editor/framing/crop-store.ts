import type { CropRatio } from '@trimo/core'
import { useEditor } from '../editor-store'
import { useToolStore } from '../tools/tool-store'

export const CROP_TOOL_ID = 'clip.crop'

export const useCropRatio = (clipId: string | undefined): CropRatio =>
  useToolStore((state) =>
    state.crop.clipId === clipId ? state.crop.ratio : 'free'
  )

export const setCropRatio = (clipId: string, ratio: CropRatio) =>
  useToolStore.setState({ crop: { clipId, ratio } })

export const useCroppingClipId = () => {
  const cropping = useToolStore((state) => state.panelId === CROP_TOOL_ID)
  const clipId = useEditor((state) => state.selectedClipId)
  return cropping ? clipId : null
}
