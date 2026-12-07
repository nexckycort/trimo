import AutoAwesomeIcon from '~icons/material-symbols/auto-awesome'
import { strings } from '@/i18n/strings'
import type { Tool } from '../tools/types'
import { EffectPanel } from './effect-panel'

export const effectTools: Tool[] = [
  {
    id: 'clip.effects',
    label: strings.effects.title,
    icon: AutoAwesomeIcon,
    scope: 'clip',
    order: 405,
    shortcut: ['shift+e'],
    panel: EffectPanel,
  },
]
