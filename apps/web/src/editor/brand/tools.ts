import { MIN_CLIP_US, projectDurationUs } from '@trimo/core'
import PaletteIcon from '~icons/material-symbols/palette'
import { strings } from '@/i18n/strings'
import type { Tool } from '../tools/types'
import { BrandMediaPanel } from './brand-media-panel'
import { BrandPanel } from './brand-panel'

export const brandTools: Tool[] = [
  {
    id: 'brand',
    scope: 'root',
    label: strings.brand.title,
    icon: PaletteIcon,
    order: 675,
    panel: BrandPanel,
  },
  {
    id: 'text.brand',
    label: strings.brand.editorTool,
    icon: PaletteIcon,
    scope: 'menu:text',
    order: 320,
    isEnabled: (state) => projectDurationUs(state.project) >= MIN_CLIP_US,
    panel: BrandMediaPanel,
  },
]
