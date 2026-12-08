import { canStabilize } from '@trimo/core'
import VideoStableIcon from '~icons/material-symbols/video-stable'
import { strings } from '@/i18n/strings'
import { selectedClipOf } from '../tools/selected'
import type { Tool } from '../tools/types'
import { motionAnalyzer } from './motion-analyzer'
import { StabilizePanel } from './stabilize-panel'

export const stabilizeTools: Tool[] = [
  {
    id: 'clip.stabilize',
    label: strings.stabilize.title,
    icon: VideoStableIcon,
    scope: 'clip',
    order: 530,
    isVisible: () => motionAnalyzer !== null,
    isEnabled: (state) => {
      const clip = selectedClipOf(state)
      return clip !== undefined && canStabilize(state.project, clip)
    },
    panel: StabilizePanel,
  },
]
