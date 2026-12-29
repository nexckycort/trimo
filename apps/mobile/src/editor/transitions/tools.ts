import { strings } from '@/i18n/strings'
import type { Tool } from '../tools/types'
import { TransitionPanel } from './transition-panel'
import { TRANSITION_TOOL_ID } from './use-transition-cuts'

export const transitionTools: Tool[] = [
  {
    id: TRANSITION_TOOL_ID,
    label: strings.transitions.title,
    symbol: {
      ios: 'arrow.left.arrow.right.square',
      android: 'compare_arrows',
      web: 'compare_arrows',
    },
    scope: 'transition',
    order: 100,
    get panel() {
      return TransitionPanel
    },
  },
]
