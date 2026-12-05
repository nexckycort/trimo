import * as Haptics from 'expo-haptics'
import { type SharedValue, useSharedValue } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import {
  clamp,
  hitLaneItem,
  IDLE_RANGE_DRAG,
  pxToUs,
  type RangeDrag,
  SNAP_PX,
  snapDeltaUs,
  usToPx,
} from './geometry'

type Range = { id: string; startUs: number; endUs: number }

type DeltaRange = { minUs: number; maxUs: number }

const snapTick = () => {
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
}

export const useRangeDrag = (input: {
  selected: Range | undefined
  ranges: Record<'move' | 'start' | 'end', DeltaRange> | undefined
  edgesUs: number[]
  size: SharedValue<{ width: number; height: number }>
  playheadUs: SharedValue<number>
  pxPerSecond: SharedValue<number>
  markersUs: SharedValue<number[]>
  onCommit: (drag: RangeDrag) => void
}) => {
  const selected = input.selected
  const ranges = input.ranges
  const edgesUs = input.edgesUs
  const size = input.size
  const playheadUs = input.playheadUs
  const pxPerSecond = input.pxPerSecond
  const markersUs = input.markersUs
  const onCommit = input.onCommit
  const drag = useSharedValue<RangeDrag>(IDLE_RANGE_DRAG)
  const snapTargets = useSharedValue<number[]>([])

  const grab = (x: number, onSelectedRow: boolean) => {
    'worklet'
    drag.set(IDLE_RANGE_DRAG)
    if (!selected || !onSelectedRow) return false
    const originX =
      size.get().width / 2 - usToPx(playheadUs.get(), pxPerSecond.get())
    const mode = hitLaneItem(
      x,
      originX + usToPx(selected.startUs, pxPerSecond.get()),
      originX + usToPx(selected.endUs, pxPerSecond.get())
    )
    if (!mode) return false
    drag.set({
      id: selected.id,
      mode,
      deltaUs: 0,
      baseStartUs: selected.startUs,
      baseEndUs: selected.endUs,
      guideUs: null,
    })
    snapTargets.set([
      ...markersUs.get(),
      ...edgesUs,
      Math.round(playheadUs.get()),
    ])
    return true
  }

  const isDragging = () => {
    'worklet'
    return drag.get().mode !== null
  }

  const update = (translationX: number) => {
    'worklet'
    const current = drag.get()
    if (!current.mode || !ranges) return 0
    const range = ranges[current.mode]
    const targets = snapTargets.get()
    const rawUs = Math.round(pxToUs(translationX, pxPerSecond.get()))
    const snappedUs = snapDeltaUs(
      rawUs,
      current.mode,
      current.baseStartUs,
      current.baseEndUs,
      targets,
      pxToUs(SNAP_PX, pxPerSecond.get())
    )
    const deltaUs = clamp(snappedUs, range.minUs, range.maxUs)
    const startUs = current.baseStartUs + deltaUs
    const guideUs =
      snappedUs === rawUs || deltaUs !== snappedUs
        ? null
        : current.mode !== 'end' && targets.includes(startUs)
          ? startUs
          : current.baseEndUs + deltaUs
    const limit = Math.sign(snappedUs - deltaUs)
    if (deltaUs === current.deltaUs && guideUs === current.guideUs) return limit
    if (guideUs !== null && guideUs !== current.guideUs) scheduleOnRN(snapTick)
    drag.set({ ...current, deltaUs, guideUs })
    return limit
  }

  const release = () => {
    'worklet'
    const current = drag.get()
    if (current.mode && current.deltaUs !== 0) scheduleOnRN(onCommit, current)
    drag.set({ ...current, guideUs: null })
  }

  return { drag, grab, isDragging, update, release }
}
