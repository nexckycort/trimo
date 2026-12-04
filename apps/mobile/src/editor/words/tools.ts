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
    panel: WordsPanel,
    snapPoints: [300, 460],
  },
]
