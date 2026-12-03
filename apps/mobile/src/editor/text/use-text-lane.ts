import { moveText, textTrimRangeUs, trimText } from '@trimo/core'
import { useEffect } from 'react'
import { type SharedValue, useSharedValue } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import type { MarkerSnap } from '../beats/use-marker-snap'
import { useEditor, useProject } from '../editor-store'
import {
  clamp,
  hitLaneItem,
  IDLE_TEXT_DRAG,
  laneAt,
  pxToUs,
  type TextDrag,
  usToPx,
} from '../timeline/geometry'
import { nearestKeyframeUs } from '../timeline/keyframes'

type TextLaneInput = {
  size: SharedValue<{ width: number; height: number }>
  playheadUs: SharedValue<number>
  pxPerSecond: SharedValue<number>
  snap: MarkerSnap
}

export const useTextLane = ({
  size,
  playheadUs,
  pxPerSecond,
  snap,
}: TextLaneInput) => {
  const texts = useProject().texts
  const selectedId = useEditor((state) => state.selectedTextId)
  const selectText = useEditor((state) => state.selectText)
  const edit = useEditor((state) => state.edit)
  const drawn = useSharedValue(texts)
  const drag = useSharedValue<TextDrag>(IDLE_TEXT_DRAG)
  const selectedIndex = texts.findIndex((text) => text.id === selectedId)
  const selected = texts[selectedIndex]
  const ranges = selected && {
    move: { minUs: -selected.startUs, maxUs: Number.MAX_SAFE_INTEGER },
    start: textTrimRangeUs(selected, 'start'),
    end: textTrimRangeUs(selected, 'end'),
  }

  useEffect(() => {
    drawn.set(texts)
  }, [texts, drawn])

  const commitDrag = (current: TextDrag) => {
    const mode = current.mode
    if (!mode) return
    edit((project) =>
      mode === 'move'
        ? moveText(
            project,
            current.textId,
            current.baseStartUs + current.deltaUs
          )
        : trimText(project, current.textId, mode, current.deltaUs)
    )
  }

  const grab = (x: number, y: number) => {
    'worklet'
    drag.set(IDLE_TEXT_DRAG)
    if (!selected || laneAt(y) !== 'text') return false
    const originX =
      size.get().width / 2 - usToPx(playheadUs.get(), pxPerSecond.get())
    const mode = hitLaneItem(
      x,
      originX + usToPx(selected.startUs, pxPerSecond.get()),
      originX + usToPx(selected.endUs, pxPerSecond.get())
    )
    if (!mode) return false
    drag.set({
      textId: selected.id,
      mode,
      deltaUs: 0,
      baseStartUs: selected.startUs,
      baseEndUs: selected.endUs,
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
    drag.set({
      ...current,
      deltaUs: clamp(
        snap(
          Math.round(pxToUs(translationX, pxPerSecond.get())),
          current.mode,
          current.baseStartUs,
          current.baseEndUs
        ),
        range.minUs,
        range.maxUs
      ),
    })
  }

  const release = () => {
    'worklet'
    const current = drag.get()
    if (current.mode && current.deltaUs !== 0) scheduleOnRN(commitDrag, current)
  }

  const tap = (timeUs: number) => {
    'worklet'
    const hit = texts.findLast(
      (text) => timeUs >= text.startUs && timeUs < text.endUs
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
