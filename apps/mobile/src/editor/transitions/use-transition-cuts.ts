import type { PlacedClip } from '@trimo/core'
import type { SharedValue } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { useEditor } from '../editor-store'
import {
  laneAt,
  pxToUs,
  type TimelineLayout,
  TRACK_HEIGHT,
  TRACK_TOP,
} from '../timeline/geometry'
import { useToolStore } from '../tools/tool-store'
import { cutAt, TRANSITION_BUTTON } from './cut-geometry'

export const TRANSITION_TOOL_ID = 'transition.edit'

const HIT_SLOP = 8

export const useTransitionCuts = (input: {
  layout: TimelineLayout
  drawnClips: SharedValue<PlacedClip[]>
  size: SharedValue<{ width: number; height: number }>
  playheadUs: SharedValue<number>
  pxPerSecond: SharedValue<number>
  selectedClipIndex: number
}) => {
  const selectedId = useEditor((state) => state.selectedTransitionId)
  const setSelection = useEditor((state) => state.setSelection)
  const openPanel = useToolStore((state) => state.openPanel)
  const selectedIndex = useEditor((state) =>
    state.history.present.clips.findIndex(
      (clip) => clip.id === state.selectedTransitionId
    )
  )
  const drawnClips = input.drawnClips
  const size = input.size
  const playheadUs = input.playheadUs
  const pxPerSecond = input.pxPerSecond
  const selectedClipIndex = input.selectedClipIndex
  const layout = input.layout

  const selectCut = (clipId: string) => {
    if (clipId === selectedId) {
      setSelection(null)
      return
    }
    setSelection({ scope: 'transition', id: clipId })
    openPanel(TRANSITION_TOOL_ID)
  }

  const tap = (x: number, y: number) => {
    'worklet'
    const reach = TRANSITION_BUTTON / 2 + HIT_SLOP
    if (laneAt(y, layout) !== 'track') return false
    if (Math.abs(y - (TRACK_TOP + TRACK_HEIGHT / 2)) > reach) return false
    const scale = pxPerSecond.get()
    const timeUs = playheadUs.get() + pxToUs(x - size.get().width / 2, scale)
    const clips = drawnClips.get()
    const index = cutAt(clips, timeUs, pxToUs(reach, scale), selectedClipIndex)
    if (index === -1) return false
    scheduleOnRN(selectCut, clips[index]!.id)
    return true
  }

  return { selectedIndex, tap }
}
