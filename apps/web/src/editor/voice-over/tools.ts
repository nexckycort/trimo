import { projectDurationUs } from '@trimo/core'
import MicIcon from '~icons/material-symbols/mic'
import { strings } from '@/i18n/strings'
import type { Tool } from '../tools/types'
import { VoiceOverPanel } from './voice-over-panel'

export const voiceOverTools: Tool[] = [
  {
    id: 'audio.voiceOver',
    label: strings.voiceOver.title,
    icon: MicIcon,
    scope: 'menu:audio',
    order: 200,
    isEnabled: (state) => projectDurationUs(state.project) > 0,
    panel: VoiceOverPanel,
  },
]
