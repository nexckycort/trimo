import { strings } from '@/i18n/strings'
import type { Tool } from '../tools/types'
import { ChaptersHost } from './chapters-host'
import { ChaptersPanel } from './chapters-panel'

export const chapterTools: Tool[] = [
  {
    id: 'chapters',
    label: strings.chapters.title,
    symbol: {
      ios: 'list.bullet',
      android: 'format_list_bulleted',
      web: 'format_list_bulleted',
    },
    scope: 'root',
    order: 675,
    isEnabled: (state) => state.project.clips.length > 0,
    get panel() {
      return ChaptersPanel
    },
    host: ChaptersHost,
    snapPoints: [270, 430],
  },
]
