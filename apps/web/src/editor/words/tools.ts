import { isDecoration } from '@trimo/core'
import FormatColorTextIcon from '~icons/material-symbols/format-color-text'
import { strings } from '@/i18n/strings'
import { selectedTextOf } from '../text/selected-text'
import type { Tool } from '../tools/types'
import { WordsPanel } from './words-panel'

export const wordTools: Tool[] = [
  {
    id: 'text.words',
    label: strings.words.title,
    icon: FormatColorTextIcon,
    scope: 'text',
    order: 160,
    shortcut: ['W'],
    isVisible: (state) => {
      const text = selectedTextOf(state)
      return text !== undefined && !isDecoration(text)
    },
    panel: WordsPanel,
  },
]
