import { strings } from '@/i18n/strings'
import type { Tool } from '../tools/types'
import { StoryboardHost } from './storyboard-host'
import { StoryboardPanel } from './storyboard-panel'

export const storyboardTools: Tool[] = [
  {
    id: 'storyboard',
    label: strings.storyboard.title,
    symbol: { ios: 'checklist', android: 'view_list', web: 'view_list' },
    scope: 'root',
    order: 670,
    get panel() {
      return StoryboardPanel
    },
    host: StoryboardHost,
    snapPoints: [480],
  },
]
