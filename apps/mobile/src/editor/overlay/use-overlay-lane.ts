import {
  moveOverlay,
  overlayEndUs,
  overlayTrimRangeUs,
  trimOverlay,
} from '@trimo/core'
import { useEffect } from 'react'
import { type SharedValue, useSharedValue } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import type { MarkerSnap } from '../beats/use-marker-snap'
import { useEditor, useProject } from '../editor-store'
import {
  clamp,
  hitLaneItem,
  IDLE_SPAN_DRAG,
  laneAt,
  pxToUs,
  type SpanDrag,
  usToPx,
} from '../timeline/geometry'
import { nearestKeyframeUs } from '../timeline/keyframes'

type OverlayLaneInput = {
  size: SharedValue<{ width: number; height: number }>
  playheadUs: SharedValue<number>
  pxPerSecond: SharedValue<number>
  snap: MarkerSnap
}

export const useOverlayLane = ({
  size,
  playheadUs,
  pxPerSecond,
  snap,
}: OverlayLaneInput) => {
  const project = useProject()
  const overlays = project.overlays
  const selectedId = useEditor((state) => state.selectedOverlayId)
  const selectOverlay = useEditor((state) => state.selectOverlay)
  const edit = useEditor((state) => state.edit)
  const drawn = useSharedValue(overlays)
  const drag = useSharedValue<SpanDrag>(IDLE_SPAN_DRAG)
  const selectedIndex = overlays.findIndex(
    (overlay) => overlay.id === selectedId
  )
  const selected = overlays[selectedIndex]
  const asset = selected && project.assets[selected.assetId]
  const selectedEndUs = selected ? overlayEndUs(selected) : 0
  const ranges = selected && {
    move: { minUs: -selected.startUs, maxUs: Number.MAX_SAFE_INTEGER },
    start: overlayTrimRangeUs(selected, asset, 'start'),
    end: overlayTrimRangeUs(selected, asset, 'end'),
  }

  useEffect(() => {
    drawn.set(overlays)
  }, [overlays, drawn])

  const commitDrag = (current: SpanDrag) => {
    const mode = current.mode
    if (!mode) return
    edit((latest) =>
      mode === 'move'
        ? moveOverlay(latest, current.id, current.baseStartUs + current.deltaUs)
        : trimOverlay(latest, current.id, mode, current.deltaUs)
    )
  }

  const grab = (x: number, y: number) => {
    'worklet'
    drag.set(IDLE_SPAN_DRAG)
    if (!selected || laneAt(y) !== 'overlay') return false
    const originX =
      size.get().width / 2 - usToPx(playheadUs.get(), pxPerSecond.get())
    const mode = hitLaneItem(
      x,
      originX + usToPx(selected.startUs, pxPerSecond.get()),
      originX + usToPx(selectedEndUs, pxPerSecond.get())
    )
    if (!mode) return false
    drag.set({
      id: selected.id,
      mode,
      deltaUs: 0,
      baseStartUs: selected.startUs,
      baseInUs: selected.inUs,
      baseOutUs: selected.outUs,
    })
    return true
  }

  const isDragging = () => {
    'worklet'
    return drag.get().mode !== null
  }

  const update = (translationX: number) => {
    'worklet'
    const current = drag.get()
    if (!current.mode || !ranges) return
    const range = ranges[current.mode]
    const deltaUs = clamp(
      snap(
        Math.round(pxToUs(translationX, pxPerSecond.get())),
        current.mode,
        current.baseStartUs,
        current.baseStartUs + current.baseOutUs - current.baseInUs
      ),
      range.minUs,
      range.maxUs
    )
    if (deltaUs !== current.deltaUs) drag.set({ ...current, deltaUs })
  }

  const release = () => {
    'worklet'
    const current = drag.get()
    if (current.mode && current.deltaUs !== 0) scheduleOnRN(commitDrag, current)
  }

  const tap = (timeUs: number) => {
    'worklet'
    const hit = overlays.findLast(
      (overlay) =>
        timeUs >= overlay.startUs &&
        timeUs < overlay.startUs + overlay.outUs - overlay.inUs
    )
    scheduleOnRN(selectOverlay, hit && hit.id !== selected?.id ? hit.id : null)
  }

  const keyframeNear = (timeUs: number, toleranceUs: number) => {
    'worklet'
    if (!selected) return null
    const keyUs = nearestKeyframeUs(selected, timeUs, toleranceUs)
    return keyUs !== null && keyUs >= selected.startUs && keyUs <= selectedEndUs
      ? keyUs
      : null
  }

  return {
    drawn,
    drag,
    selectedIndex,
    grab,
    isDragging,
    update,
    release,
    tap,
    keyframeNear,
  }
}
