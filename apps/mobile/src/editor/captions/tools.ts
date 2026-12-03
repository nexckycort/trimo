import { strings } from '@/i18n/strings'
import type { Tool } from '../tools/types'
import { CaptionsHost } from './captions-host'
import { CaptionsPanel } from './captions-panel'

export const captionTools: Tool[] = [
  {
    id: 'text.captions',
    label: strings.captions.title,
    symbol: {
      ios: 'captions.bubble',
      android: 'closed_caption',
      web: 'closed_caption',
    },
    scope: 'menu:text',
    order: 200,
    isEnabled: (state) =>
      state.project.clips.some(
        (clip) =>
          clip.volume > 0 &&
          state.project.assets[clip.assetId]?.kind === 'video'
      ),
    panel: CaptionsPanel,
    host: CaptionsHost,
  },
]
