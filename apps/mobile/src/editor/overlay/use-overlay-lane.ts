import {
  layoutClips,
  moveOverlay,
  overlayEndUs,
  overlayTrimRangeUs,
  trimOverlay,
} from '@trimo/core'
import { useEffect } from 'react'
import { type SharedValue, useSharedValue } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { useEditor, useProject } from '../editor-store'
import {
  laneAt,
  OVERLAY_HEIGHT,
  OVERLAY_TOP,
  type RangeDrag,
  type TimelineLayout,
} from '../timeline/geometry'
import { nearestKeyframeUs } from '../timeline/keyframes'
import { rowAt } from '../timeline/lane-rows'
import { useRangeDrag } from '../timeline/use-range-drag'

type OverlayLaneInput = {
  layout: TimelineLayout
  size: SharedValue<{ width: number; height: number }>
  playheadUs: SharedValue<number>
  pxPerSecond: SharedValue<number>
  markersUs: SharedValue<number[]>
}

export const useOverlayLane = ({
  layout,
  size,
  playheadUs,
  pxPerSecond,
  markersUs,
}: OverlayLaneInput) => {
  const project = useProject()
  const overlays = project.overlays.map((overlay) => ({
    ...overlay,
    endUs: overlayEndUs(overlay),
  }))
  const rows = layout.overlayRows
  const selectedId = useEditor((state) => state.selectedOverlayId)
  const selectOverlay = useEditor((state) => state.selectOverlay)
  const edit = useEditor((state) => state.edit)
  const drawn = useSharedValue(overlays)
  const drawnRows = useSharedValue(rows)
  const selectedIndex = overlays.findIndex(
    (overlay) => overlay.id === selectedId
  )
  const selected = overlays[selectedIndex]
  const asset = selected && project.assets[selected.assetId]
  const ranges = selected && {
    move: { minUs: -selected.startUs, maxUs: Number.MAX_SAFE_INTEGER },
    start: overlayTrimRangeUs(selected, asset, 'start'),
    end: overlayTrimRangeUs(selected, asset, 'end'),
  }
  const edgesUs = [
    ...layoutClips(project.clips).flatMap((clip) => [clip.startUs, clip.endUs]),
    ...[...overlays, ...project.texts].flatMap((item) =>
      item.id === selectedId ? [] : [item.startUs, item.endUs]
    ),
  ]

  useEffect(() => {
    drawn.set(overlays)
    drawnRows.set(rows)
  }, [overlays, rows, drawn, drawnRows])

  const commitDrag = (current: RangeDrag) => {
    const mode = current.mode
    if (!mode) return
    edit((latest) =>
      mode === 'move'
        ? moveOverlay(latest, current.id, current.baseStartUs + current.deltaUs)
        : trimOverlay(latest, current.id, mode, current.deltaUs)
    )
  }

  const rangeDrag = useRangeDrag({
    selected,
    ranges,
    edgesUs,
    size,
    playheadUs,
    pxPerSecond,
    markersUs,
    onCommit: commitDrag,
  })

  const onSelectedRow = (y: number) => {
    'worklet'
    return (
      laneAt(y, layout) === 'overlay' &&
      rowAt(y, OVERLAY_TOP, OVERLAY_HEIGHT) === rows[selectedIndex]
    )
  }

  const grab = (x: number, y: number) => {
    'worklet'
    return rangeDrag.grab(x, onSelectedRow(y))
  }

  const tap = (timeUs: number, y: number) => {
    'worklet'
    const row = rowAt(y, OVERLAY_TOP, OVERLAY_HEIGHT)
    const hit = overlays.findLast(
      (overlay, index) =>
        rows[index] === row &&
        timeUs >= overlay.startUs &&
        timeUs < overlay.endUs
    )
    scheduleOnRN(selectOverlay, hit && hit.id !== selected?.id ? hit.id : null)
  }

  const keyframeNear = (timeUs: number, toleranceUs: number, y: number) => {
    'worklet'
    if (!selected || !onSelectedRow(y)) return null
    const keyUs = nearestKeyframeUs(selected, timeUs, toleranceUs)
    return keyUs !== null &&
      keyUs >= selected.startUs &&
      keyUs <= selected.endUs
      ? keyUs
      : null
  }

  return {
    drawn,
    drawnRows,
    drag: rangeDrag.drag,
    selectedIndex,
    grab,
    isDragging: rangeDrag.isDragging,
    update: rangeDrag.update,
    release: rangeDrag.release,
    tap,
    keyframeNear,
  }
}
