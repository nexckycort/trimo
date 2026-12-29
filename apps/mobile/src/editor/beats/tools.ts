import { projectDurationUs } from '@trimo/core'
import { strings } from '@/i18n/strings'
import type { Tool } from '../tools/types'
import { BeatsPanel } from './beats-panel'

export const beatTools: Tool[] = [
  {
    id: 'audio.beats',
    label: strings.beats.title,
    symbol: { ios: 'metronome', android: 'graphic_eq', web: 'graphic_eq' },
    scope: 'menu:audio',
    order: 300,
    isEnabled: (state) => projectDurationUs(state.project) > 0,
    get panel() {
      return BeatsPanel
    },
  },
]
