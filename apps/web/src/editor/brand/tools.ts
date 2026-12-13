import { MIN_CLIP_US, projectDurationUs } from '@trimo/core'
import BrandFamilyIcon from '~icons/material-symbols/brand-family'
import PaletteIcon from '~icons/material-symbols/palette'
import { strings } from '@/i18n/strings'
import type { Tool } from '../tools/types'
import { BrandMediaPanel } from './brand-media-panel'
import { EditorBrandPanel } from './brand-panel'

export const brandTools: Tool[] = [
  {
    id: 'text.brand',
    label: strings.brand.editorTool,
    icon: PaletteIcon,
    scope: 'menu:text',
    order: 320,
    isEnabled: (state) => projectDurationUs(state.project) >= MIN_CLIP_US,
    panel: BrandMediaPanel,
  },
  {
    id: 'brand',
    label: strings.brand.title,
    icon: BrandFamilyIcon,
    scope: 'menu:text',
    order: 330,
    panel: EditorBrandPanel,
  },
]
