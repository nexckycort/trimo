import type { PlacedClip, TrimEdge } from '@trimo/core'
import {
  type SharedValue,
  useAnimatedReaction,
  useSharedValue,
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import type { MarkerSnap } from '../beats/use-marker-snap'
import { clamp, pxToUs, type TrimGrab, usToPx } from './geometry'
import { lightTick } from './light-tick'
import { useEdgeAutoscroll } from './use-edge-autoscroll'
import type { useEdgeSnap } from './use-edge-snap'
import { useOncePerFrame } from './use-once-per-frame'
import type { useTrimGuide } from './use-trim-guide'

type DraggedLane = {
  isDragging: () => boolean
  update: (translationX: number) => number
}

// React Compiler hoists capture-free arrows out of worklets into plain JS functions.
export const isLaneDragging = (lane: { isDragging: () => boolean }) => {
  'worklet'
  return lane.isDragging()
}

export const useTimelineDrag = (input: {
  lanes: DraggedLane[]
  size: SharedValue<{ width: number; height: number }>
  pxPerSecond: SharedValue<number>
  playheadUs: SharedValue<number>
  durationUs: number
  panStartUs: SharedValue<number>
  selected: PlacedClip | undefined
  trimRanges: Record<TrimEdge, { minUs: number; maxUs: number }> | undefined
  trimGrab: SharedValue<TrimGrab>
  trimViewUs: SharedValue<number | null>
  trimDeltaUs: SharedValue<number>
  trimAtLimit: SharedValue<boolean>
  edgeSnap: ReturnType<typeof useEdgeSnap>
  trimGuide: ReturnType<typeof useTrimGuide>
  markerSnap: MarkerSnap
}) => {
  const lanes = input.lanes
  const pxPerSecond = input.pxPerSecond
  const playheadUs = input.playheadUs
  const durationUs = input.durationUs
  const panStartUs = input.panStartUs
  const selected = input.selected
  const trimRanges = input.trimRanges
  const trimGrab = input.trimGrab
  const trimViewUs = input.trimViewUs
  const trimDeltaUs = input.trimDeltaUs
  const trimAtLimit = input.trimAtLimit
  const edgeSnap = input.edgeSnap
  const trimGuide = input.trimGuide
  const markerSnap = input.markerSnap
  const autoscroll = useEdgeAutoscroll({
    size: input.size,
    pxPerSecond,
    playheadUs,
    trimViewUs,
  })

  const scrubTo = (translationX: number) => {
    'worklet'
    const nextUs = edgeSnap.snap(
      clamp(
        panStartUs.get() - pxToUs(translationX, pxPerSecond.get()),
        0,
        durationUs
      )
    )
    if (nextUs !== playheadUs.get()) playheadUs.set(nextUs)
  }

  const dragTo = (translationX: number) => {
    'worklet'
    const draggedPx =
      translationX + usToPx(autoscroll.scrolledUs.get(), pxPerSecond.get())
    const dragging = lanes.find(isLaneDragging)
    if (dragging) {
      autoscroll.limit.set(dragging.update(draggedPx))
      return
    }
    const viewUs = trimViewUs.get()
    if (viewUs === null || !selected || !trimRanges) {
      return scrubTo(translationX)
    }
    const edge = trimGrab.get().edge
    const range = trimRanges[edge]
    const rawUs = trimGuide.snap(
      markerSnap(
        Math.round(pxToUs(draggedPx, pxPerSecond.get())),
        edge,
        selected.startUs,
        selected.endUs
      ),
      viewUs - (edge === 'start' ? selected.startUs : selected.endUs)
    )
    const deltaUs = clamp(rawUs, range.minUs, range.maxUs)
    const atLimit = deltaUs !== rawUs
    if (atLimit && !trimAtLimit.get()) scheduleOnRN(lightTick)
    trimAtLimit.set(atLimit)
    autoscroll.limit.set(Math.sign(rawUs - deltaUs))
    trimDeltaUs.set(deltaUs)
    playheadUs.set(
      edge === 'start'
        ? selected.startUs + Math.max(0, deltaUs)
        : selected.endUs + Math.min(0, deltaUs) - 1
    )
  }

  useAnimatedReaction(
    () => autoscroll.scrolledUs.get(),
    () => {
      if (autoscroll.active.get()) dragTo(autoscroll.translationX.get())
    }
  )

  const latestX = useSharedValue(0)
  const latestTranslationX = useSharedValue(0)

  const frame = useOncePerFrame(() => {
    'worklet'
    const translation = latestTranslationX.get()
    if (!autoscroll.active.get()) return scrubTo(translation)
    autoscroll.track(latestX.get(), translation)
    dragTo(translation)
  })

  const update = (x: number, translationX: number) => {
    'worklet'
    if (autoscroll.active.get()) latestX.set(x)
    latestTranslationX.set(translationX)
    frame.request()
  }

  const release = () => {
    'worklet'
    frame.cancel()
    autoscroll.end()
  }

  return { holdEdge: autoscroll.begin, update, settle: frame.flush, release }
}
