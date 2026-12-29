import { duplicateAudioClip, projectDurationUs } from '@trimo/core'
import { randomUUID } from 'expo-crypto'
import { strings } from '@/i18n/strings'
import type { Tool } from '../tools/types'
import { SoundsPanel } from './sounds-panel'

export const soundTools: Tool[] = [
  {
    id: 'audio.sounds',
    label: strings.sounds.title,
    symbol: {
      ios: 'speaker.wave.2.bubble',
      android: 'campaign',
      web: 'campaign',
    },
    scope: 'menu:audio',
    order: 120,
    isEnabled: (state) => projectDurationUs(state.project) > 0,
    get panel() {
      return SoundsPanel
    },
    snapPoints: [300, 520],
  },
  {
    id: 'audio.duplicate',
    label: strings.timing.duplicate,
    symbol: {
      ios: 'plus.square.on.square',
      android: 'content_copy',
      web: 'content_copy',
    },
    scope: 'audio',
    order: 210,
    onPress: (context) => {
      const id = context.selection?.id
      if (!id) return
      const copyId = randomUUID()
      context.edit((project) => duplicateAudioClip(project, id, copyId))
      context.select({ scope: 'audio', id: copyId })
    },
  },
]
