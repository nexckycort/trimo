import { canStabilize } from '@trimo/core'
import { strings } from '@/i18n/strings'
import type { Tool } from '../tools/types'
import { StabilizePanel } from './stabilize-panel'
import { motionAnalysisAvailable } from './stabilize-store'

export const stabilizeTools: Tool[] = [
  {
    id: 'clip.stabilize',
    label: strings.stabilize.title,
    symbol: { ios: 'level', android: 'video_stable', web: 'video_stable' },
    scope: 'clip',
    order: 530,
    isVisible: () => motionAnalysisAvailable,
    isEnabled: (state) => {
      const clip = state.project.clips.find(
        (item) => item.id === state.selection?.id
      )
      return clip !== undefined && canStabilize(state.project, clip)
    },
    panel: StabilizePanel,
  },
]
