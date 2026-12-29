import { strings } from '@/i18n/strings'
import type { Tool } from '../tools/types'
import { ClipHslPanel } from './hsl-panel'

export const hslTools: Tool[] = [
  {
    id: 'clip.hsl',
    label: strings.hsl.title,
    symbol: { ios: 'paintpalette', android: 'palette', web: 'palette' },
    scope: 'clip',
    order: 415,
    get panel() {
      return ClipHslPanel
    },
    snapPoints: [300, 470],
  },
]
