import TrendingUpIcon from '~icons/material-symbols/trending-up'
import VolumeUpIcon from '~icons/material-symbols/volume-up'
import { strings } from '@/i18n/strings'
import { isVideoSelected } from '../tools/selected'
import type { Tool } from '../tools/types'
import { FadePanel } from './fade-panel'
import { VolumePanel } from './volume-panel'

export const audioTools: Tool[] = [
  {
    id: 'clip.volume',
    label: strings.audio.volume,
    icon: VolumeUpIcon,
    scope: 'clip',
    order: 300,
    shortcut: ['v'],
    isEnabled: isVideoSelected,
    panel: VolumePanel,
  },
  {
    id: 'clip.fade',
    label: strings.audio.fade,
    icon: TrendingUpIcon,
    scope: 'clip',
    order: 310,
    shortcut: ['shift+f'],
    isEnabled: isVideoSelected,
    panel: FadePanel,
  },
]
