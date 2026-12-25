import { isDecoration } from '@trimo/core'
import { strings } from '@/i18n/strings'
import type { Tool } from '../tools/types'
import { WordsPanel } from './words-panel'

export const wordTools: Tool[] = [
  {
    id: 'text.words',
    label: strings.words.title,
    symbol: {
      ios: 'character.cursor.ibeam',
      android: 'format_color_text',
      web: 'format_color_text',
    },
    scope: 'text',
    order: 160,
    isVisible: (state) =>
      state.project.texts.some(
        (text) => text.id === state.selection?.id && !isDecoration(text)
      ),
    panel: WordsPanel,
    snapPoints: [240, 460],
  },
]
