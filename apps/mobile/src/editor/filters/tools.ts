import { strings } from '@/i18n/strings'
import { selectClipAtPlayhead } from '../clip/tools'
import type { Tool } from '../tools/types'
import { FilterPanel } from './filter-panel'

const SYMBOL = {
  ios: 'camera.filters',
  android: 'photo_filter',
  web: 'photo_filter',
} as const

export const filterTools: Tool[] = [
  {
    id: 'filters',
    label: strings.filters.title,
    symbol: SYMBOL,
    scope: 'root',
    order: 500,
    isEnabled: (state) => state.project.clips.length > 0,
    onPress: (context) => {
      if (selectClipAtPlayhead(context)) context.openPanel('clip.filters')
    },
  },
  {
    id: 'clip.filters',
    label: strings.filters.title,
    symbol: SYMBOL,
    scope: 'clip',
    order: 400,
    panel: FilterPanel,
  },
]
