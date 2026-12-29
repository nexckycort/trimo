import { strings } from '@/i18n/strings'
import type { Tool } from '../tools/types'
import { clipHasSize } from './clip-has-size'
import { CROP_TOOL_ID } from './crop-store'
import { CropPanel, TransformPanel } from './framing-panels'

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
    isEnabled: clipHasSize,
    get panel() {
      return TransformPanel
    },
  },
  {
    id: CROP_TOOL_ID,
    label: strings.framing.crop,
    symbol: { ios: 'crop', android: 'crop', web: 'crop' },
    scope: 'clip',
    order: 510,
    isEnabled: clipHasSize,
    get panel() {
      return CropPanel
    },
    snapPoints: [340],
  },
]
