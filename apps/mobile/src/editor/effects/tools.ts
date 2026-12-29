import { strings } from '@/i18n/strings'
import type { Tool } from '../tools/types'
import { EffectPanel } from './effect-panel'

export const effectTools: Tool[] = [
  {
    id: 'clip.effects',
    label: strings.effects.title,
    symbol: {
      ios: 'wand.and.stars',
      android: 'auto_awesome',
      web: 'auto_awesome',
    },
    scope: 'clip',
    order: 405,
    get panel() {
      return EffectPanel
    },
  },
]
