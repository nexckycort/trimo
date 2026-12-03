import { projectDurationUs } from '@trimo/core'
import { strings } from '@/i18n/strings'
import type { Tool } from '../tools/types'
import { VoiceOverHost } from './voice-over-host'
import { openVoiceOver } from './voice-over-store'

export const voiceOverTools: Tool[] = [
  {
    id: 'audio.voiceOver',
    label: strings.voiceOver.title,
    symbol: { ios: 'mic', android: 'mic', web: 'mic' },
    scope: 'menu:audio',
    order: 200,
    isEnabled: (state) => projectDurationUs(state.project) > 0,
    host: VoiceOverHost,
    onPress: async (context) => {
      context.closePanel()
      await context.pause()
      openVoiceOver()
    },
  },
]
