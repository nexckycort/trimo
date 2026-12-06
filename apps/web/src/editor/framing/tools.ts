import CropIcon from '~icons/material-symbols/crop'
import TransformIcon from '~icons/material-symbols/transform'
import { strings } from '@/i18n/strings'
import { hasVisualSize } from '../tools/selected'
import type { Tool } from '../tools/types'
import { CropPanel } from './crop-panel'
import { CROP_TOOL_ID } from './crop-store'
import { TransformPanel } from './transform-panel'

export const framingTools: Tool[] = [
  {
    id: 'clip.transform',
    label: strings.framing.transform,
    icon: TransformIcon,
    scope: 'clip',
    order: 500,
    shortcut: ['shift+t'],
    isEnabled: hasVisualSize,
    panel: TransformPanel,
  },
  {
    id: CROP_TOOL_ID,
    label: strings.framing.crop,
    icon: CropIcon,
    scope: 'clip',
    order: 510,
    shortcut: ['c'],
    isEnabled: hasVisualSize,
    panel: CropPanel,
  },
]
