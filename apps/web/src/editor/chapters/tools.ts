import ChaptersIcon from '~icons/material-symbols/format-list-bulleted'
import { strings } from '@/i18n/strings'
import type { Tool } from '../tools/types'
import { ChaptersPanel } from './chapters-panel'

export const chapterTools: Tool[] = [
  {
    id: 'chapters',
    label: strings.chapters.title,
    icon: ChaptersIcon,
    scope: 'root',
    order: 675,
    isEnabled: (state) => state.project.clips.length > 0,
    panel: ChaptersPanel,
  },
]
