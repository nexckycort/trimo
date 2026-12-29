import { MIN_CLIP_US, projectDurationUs } from '@trimo/core'
import { strings } from '@/i18n/strings'
import type { Tool } from '../tools/types'
import { BrandMediaPanel } from './brand-media-panel'

export const brandTools: Tool[] = [
  {
    id: 'text.brand',
    label: strings.brand.editorTool,
    symbol: { ios: 'paintpalette', android: 'palette', web: 'palette' },
    scope: 'menu:text',
    order: 150,
    isEnabled: (state) => projectDurationUs(state.project) >= MIN_CLIP_US,
    get panel() {
      return BrandMediaPanel
    },
  },
]
