import { layoutClips, moveText, textTrimRangeUs, trimText } from '@trimo/core'
import { useEffect } from 'react'
import { type SharedValue, useSharedValue } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { useEditor, useProject } from '../editor-store'
import { laneAt, type RangeDrag } from '../timeline/geometry'
import { nearestKeyframeUs } from '../timeline/keyframes'
import {
  textRowAt,
  textRowCount,
  textRows,
  timelineHeight,
} from '../timeline/text-rows'
import { useRangeDrag } from '../timeline/use-range-drag'

type TextLaneInput = {
  size: SharedValue<{ width: number; height: number }>
  playheadUs: SharedValue<number>
  pxPerSecond: SharedValue<number>
  markersUs: SharedValue<number[]>
}

export const useTextLane = ({
  size,
  playheadUs,
  pxPerSecond,
  markersUs,
}: TextLaneInput) => {
  const project = useProject()
  const texts = project.texts
  const rows = textRows(texts)
  const selectedId = useEditor((state) => state.selectedTextId)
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

  const grab = (x: number, y: number) => {
    'worklet'
    return rangeDrag.grab(
      x,
      laneAt(y) === 'text' && textRowAt(y) === rows[selectedIndex]
    )
  }

  const tap = (timeUs: number, y: number) => {
    'worklet'
    const row = textRowAt(y)
    const hit = texts.findLast(
      (text, index) =>
        rows[index] === row && timeUs >= text.startUs && timeUs < text.endUs
    )
    scheduleOnRN(selectText, hit && hit.id !== selected?.id ? hit.id : null)
  }

  const keyframeNear = (timeUs: number, toleranceUs: number) => {
    'worklet'
    if (!selected) return null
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
    height: timelineHeight(textRowCount(rows)),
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
