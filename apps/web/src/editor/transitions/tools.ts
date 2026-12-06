import CompareArrowsIcon from '~icons/material-symbols/compare-arrows'
import { strings } from '@/i18n/strings'
import type { Tool } from '../tools/types'
import { TransitionPanel } from './transition-panel'

export const TRANSITION_TOOL_ID = 'transition.edit'

export const transitionTools: Tool[] = [
  {
    id: 'clip.transition',
    label: strings.transitions.title,
    icon: CompareArrowsIcon,
    scope: 'clip',
    order: 130,
    shortcut: ['t'],
    isEnabled: (state) => {
      const clips = state.project.clips
      const index = clips.findIndex((clip) => clip.id === state.selection?.id)
      return index >= 0 && index < clips.length - 1
    },
    onPress: (context) => {
      const id = context.selection?.id
      if (!id) return
      context.select({ scope: 'transition', id })
      context.openPanel(TRANSITION_TOOL_ID)
    },
  },
  {
    id: TRANSITION_TOOL_ID,
    label: strings.transitions.title,
    icon: CompareArrowsIcon,
    scope: 'transition',
    order: 100,
    panel: TransitionPanel,
  },
]
