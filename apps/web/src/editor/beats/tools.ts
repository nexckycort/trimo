import { projectDurationUs } from '@trimo/core'
import GraphicEqIcon from '~icons/material-symbols/graphic-eq'
import { strings } from '@/i18n/strings'
import type { Tool } from '../tools/types'
import { BeatsPanel } from './beats-panel'

export const beatTools: Tool[] = [
  {
    id: 'audio.beats',
    label: strings.beats.title,
    icon: GraphicEqIcon,
    scope: 'menu:audio',
    order: 300,
    isEnabled: (state) => projectDurationUs(state.project) > 0,
    panel: BeatsPanel,
  },
]
