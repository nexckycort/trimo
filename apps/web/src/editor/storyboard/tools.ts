import StoryboardIcon from '~icons/material-symbols/view-list'
import { strings } from '@/i18n/strings'
import type { Tool } from '../tools/types'
import { StoryboardPanel } from './storyboard-panel'

export const storyboardTools: Tool[] = [
  {
    id: 'root.storyboard',
    label: strings.storyboard.title,
    icon: StoryboardIcon,
    scope: 'root',
    order: 670,
    panel: StoryboardPanel,
  },
]
