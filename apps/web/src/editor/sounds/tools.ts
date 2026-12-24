import { duplicateAudioClip, projectDurationUs } from '@trimo/core'
import CampaignIcon from '~icons/material-symbols/campaign-outline'
import ContentCopyIcon from '~icons/material-symbols/content-copy'
import { strings } from '@/i18n/strings'
import type { Tool } from '../tools/types'
import { SoundsPanel } from './sounds-panel'

export const soundTools: Tool[] = [
  {
    id: 'audio.sounds',
    label: strings.sounds.title,
    icon: CampaignIcon,
    scope: 'menu:audio',
    order: 120,
    isEnabled: (state) => projectDurationUs(state.project) > 0,
    panel: SoundsPanel,
  },
  {
    id: 'audio.duplicate',
    label: strings.timing.duplicate,
    icon: ContentCopyIcon,
    scope: 'audio',
    order: 210,
    shortcut: ['D'],
    onPress: (context) => {
      const id = context.selection?.id
      if (!id) return
      const copyId = crypto.randomUUID()
      context.edit((project) => duplicateAudioClip(project, id, copyId))
      context.select({ scope: 'audio', id: copyId })
    },
  },
]
