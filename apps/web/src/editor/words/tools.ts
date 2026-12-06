import FormatColorTextIcon from '~icons/material-symbols/format-color-text'
import { strings } from '@/i18n/strings'
import type { Tool } from '../tools/types'
import { WordsPanel } from './words-panel'

export const wordTools: Tool[] = [
  {
    id: 'text.words',
    label: strings.words.title,
    icon: FormatColorTextIcon,
    scope: 'text',
    order: 160,
    shortcut: ['w'],
    panel: WordsPanel,
  },
]
