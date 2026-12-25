import {
  layoutClips,
  moveText,
  overlayEndUs,
  textTrimRangeUs,
  timelineTextId,
  timelineTexts,
  trimText,
} from '@trimo/core'
import { useEffect } from 'react'
import { type SharedValue, useSharedValue } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { useEditor, useProject } from '../editor-store'
import {
  laneAt,
  type RangeDrag,
  TEXT_HEIGHT,
  type TimelineLayout,
} from '../timeline/geometry'
import { nearestKeyframeUs } from '../timeline/keyframes'
import { rowAt } from '../timeline/lane-rows'
import { useRangeDrag } from '../timeline/use-range-drag'

type TextLaneInput = {
  layout: TimelineLayout
  size: SharedValue<{ width: number; height: number }>
  playheadUs: SharedValue<number>
  pxPerSecond: SharedValue<number>
  markersUs: SharedValue<number[]>
}

export const useTextLane = ({
  layout,
  size,
  playheadUs,
  pxPerSecond,
  markersUs,
}: TextLaneInput) => {
  const project = useProject()
  const texts = timelineTexts(project.texts)
  const rows = texts.map(
    (text) => layout.textRows[project.texts.indexOf(text)] ?? 0
  )
  const selectedId = useEditor(
    (state) =>
      state.selectedTextId &&
      timelineTextId(state.history.present.texts, state.selectedTextId)
  )
  const selectText = useEditor((state) => state.selectText)
  const edit = useEditor((state) => state.edit)
  const drawn = useSharedValue(texts)
  const drawnRows = useSharedValue(rows)
  const selectedIndex = texts.findIndex((text) => text.id === selectedId)
  const selected = texts[selectedIndex]
  const edgesUs = [
    ...layoutClips(project.clips).flatMap((clip) => [clip.startUs, clip.endUs]),
    ...texts.flatMap((text) =>
      text.id === selectedId ? [] : [text.startUs, text.endUs]
    ),
    ...project.overlays.flatMap((overlay) => [
      overlay.startUs,
      overlayEndUs(overlay),
    ]),
  ]
  const ranges = selected && {
    move: { minUs: -selected.startUs, maxUs: Number.MAX_SAFE_INTEGER },
    start: textTrimRangeUs(selected, 'start'),
    end: textTrimRangeUs(selected, 'end'),
  }

  useEffect(() => {
    drawn.set(texts)
    drawnRows.set(rows)
  }, [texts, rows, drawn, drawnRows])

  const commitDrag = (current: RangeDrag) => {
    const mode = current.mode
    if (!mode) return
    edit((draft) =>
      mode === 'move'
        ? moveText(draft, current.id, current.baseStartUs + current.deltaUs)
        : trimText(draft, current.id, mode, current.deltaUs)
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
      laneAt(y, layout) === 'text' &&
      rowAt(y, layout.textTop, TEXT_HEIGHT) === rows[selectedIndex]
    )
  }

  const grab = (x: number, y: number) => {
    'worklet'
    return rangeDrag.grab(x, onSelectedRow(y))
  }

  const tap = (timeUs: number, y: number) => {
    'worklet'
    const row = rowAt(y, layout.textTop, TEXT_HEIGHT)
    const hit = texts.findLast(
      (text, index) =>
        rows[index] === row && timeUs >= text.startUs && timeUs < text.endUs
    )
    scheduleOnRN(selectText, hit && hit.id !== selected?.id ? hit.id : null)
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
