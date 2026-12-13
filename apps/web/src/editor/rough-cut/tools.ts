import AlignHorizontalCenterIcon from '~icons/material-symbols/align-horizontal-center'
import VoiceOverOffIcon from '~icons/material-symbols/voice-over-off'
import { strings } from '@/i18n/strings'
import { isVideoSelected } from '../tools/selected'
import type { Tool } from '../tools/types'
import { SilencesPanel } from './silences-panel'
import { SnapPanel } from './snap-panel'

export const roughCutTools: Tool[] = [
  {
    id: 'clip.silences',
    label: strings.roughCut.silences,
    icon: VoiceOverOffIcon,
    scope: 'clip',
    order: 240,
    isEnabled: isVideoSelected,
    panel: SilencesPanel,
  },
  {
    id: 'clip.snap-cuts',
    label: strings.roughCut.snap,
    icon: AlignHorizontalCenterIcon,
    scope: 'clip',
    order: 250,
    isEnabled: (state) =>
      state.project.clips.length > 1 && state.project.markers.length > 0,
    panel: SnapPanel,
  },
]
