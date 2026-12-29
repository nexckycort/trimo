import { strings } from '@/i18n/strings'
import type { Tool, ToolState } from '../tools/types'
import { SilencesPanel } from './silences-panel'
import { SnapPanel } from './snap-panel'

export const isVideoSelected = (state: ToolState) => {
  const clip = state.project.clips.find(
    (item) => item.id === state.selection?.id
  )
  return (
    clip !== undefined && state.project.assets[clip.assetId]?.kind === 'video'
  )
}

export const roughCutTools: Tool[] = [
  {
    id: 'clip.silences',
    label: strings.roughCut.silences,
    symbol: {
      ios: 'waveform.slash',
      android: 'voice_over_off',
      web: 'voice_over_off',
    },
    scope: 'clip',
    order: 240,
    isEnabled: isVideoSelected,
    get panel() {
      return SilencesPanel
    },
    snapPoints: [380],
  },
  {
    id: 'clip.snap-cuts',
    label: strings.roughCut.snap,
    symbol: {
      ios: 'align.horizontal.center',
      android: 'align_horizontal_center',
      web: 'align_horizontal_center',
    },
    scope: 'clip',
    order: 250,
    isEnabled: (state) =>
      state.project.clips.length > 1 && state.project.markers.length > 0,
    get panel() {
      return SnapPanel
    },
  },
]
