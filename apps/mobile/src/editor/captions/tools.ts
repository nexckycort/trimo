import { isCaption } from '@trimo/core'
import { strings } from '@/i18n/strings'
import type { Tool } from '../tools/types'
import { CAPTION_LINES_TOOL, CaptionLinesPanel } from './caption-lines-panel'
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
  {
    id: CAPTION_LINES_TOOL,
    label: strings.captions.lines,
    symbol: { ios: 'text.alignleft', android: 'subject', web: 'subject' },
    scope: 'menu:text',
    order: 210,
    isEnabled: (state) => state.project.texts.some(isCaption),
    panel: CaptionLinesPanel,
    snapPoints: [300, 520],
  },
]
