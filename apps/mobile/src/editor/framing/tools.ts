import { strings } from '@/i18n/strings'
import type { Tool, ToolState } from '../tools/types'
import { CROP_TOOL_ID } from './crop-store'
import { CropPanel, TransformPanel } from './framing-panels'

const hasSize = (state: ToolState) => {
  const clip = state.project.clips.find(
    (candidate) => candidate.id === state.selection?.id
  )
  const asset = clip && state.project.assets[clip.assetId]
  return asset !== undefined && asset.width > 0 && asset.height > 0
}

export const framingTools: Tool[] = [
  {
    id: 'clip.transform',
    label: strings.framing.transform,
    symbol: {
      ios: 'arrow.up.and.down.and.arrow.left.and.right',
      android: 'transform',
      web: 'transform',
    },
    scope: 'clip',
    order: 500,
    isEnabled: hasSize,
    panel: TransformPanel,
  },
  {
    id: CROP_TOOL_ID,
    label: strings.framing.crop,
    symbol: { ios: 'crop', android: 'crop', web: 'crop' },
    scope: 'clip',
    order: 510,
    isEnabled: hasSize,
    panel: CropPanel,
    snapPoints: [340],
  },
]
