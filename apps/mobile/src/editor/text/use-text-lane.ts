import { layoutClips, moveText, textTrimRangeUs, trimText } from '@trimo/core'
import * as Haptics from 'expo-haptics'
import { useEffect } from 'react'
import { type SharedValue, useSharedValue } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { useEditor, useProject } from '../editor-store'
import {
  clamp,
  hitLaneItem,
  IDLE_TEXT_DRAG,
  laneAt,
  pxToUs,
  SNAP_PX,
  snapDeltaUs,
  type TextDrag,
  usToPx,
} from '../timeline/geometry'
import { nearestKeyframeUs } from '../timeline/keyframes'
import {
  textRowAt,
  textRowCount,
  textRows,
  timelineHeight,
} from '../timeline/text-rows'

const snapTick = () => {
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
}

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
  const snapTargets = useSharedValue<number[]>([])
  const drag = useSharedValue<TextDrag>(IDLE_TEXT_DRAG)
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

  const commitDrag = (current: TextDrag) => {
    const mode = current.mode
    if (!mode) return
    edit((draft) =>
      mode === 'move'
        ? moveText(draft, current.textId, current.baseStartUs + current.deltaUs)
        : trimText(draft, current.textId, mode, current.deltaUs)
    )
  }

  const grab = (x: number, y: number) => {
    'worklet'
    drag.set(IDLE_TEXT_DRAG)
    if (
      !selected ||
      laneAt(y) !== 'text' ||
      textRowAt(y) !== rows[selectedIndex]
    )
      return false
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
    if (!current.mode || !ranges) return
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
    if (guideUs !== null && guideUs !== current.guideUs) scheduleOnRN(snapTick)
    drag.set({ ...current, deltaUs, guideUs })
  }

  const release = () => {
    'worklet'
    const current = drag.get()
    if (current.mode && current.deltaUs !== 0) scheduleOnRN(commitDrag, current)
    drag.set({ ...current, guideUs: null })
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
