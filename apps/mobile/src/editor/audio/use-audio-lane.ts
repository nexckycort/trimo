import {
  audioClipEndUs,
  audioTrimRangeUs,
  type Project,
  type TrimEdge,
} from '@trimo/core'
import { useEffect } from 'react'
import { type SharedValue, useSharedValue } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import type { MarkerSnap } from '../beats/use-marker-snap'
import {
  type SpanDrag,
  clamp,
  hitLaneItem,
  IDLE_SPAN_DRAG,
  laneAt,
  pxToUs,
  type TimelineLayout,
  usToPx,
} from '../timeline/geometry'

type AudioLaneInput = {
  project: Project
  layout: TimelineLayout
  selectedId: string | null
  size: SharedValue<{ width: number; height: number }>
  playheadUs: SharedValue<number>
  pxPerSecond: SharedValue<number>
  snap: MarkerSnap
  onSelect: (audioClipId: string | null) => void
  onMove: (audioClipId: string, startUs: number) => void
  onTrim: (audioClipId: string, edge: TrimEdge, deltaUs: number) => void
}

export const useAudioLane = (input: AudioLaneInput) => {
  const clips = input.project.audioClips
  const drawn = useSharedValue(clips)
  const drag = useSharedValue<SpanDrag>(IDLE_SPAN_DRAG)
  const selectedIndex = clips.findIndex((clip) => clip.id === input.selectedId)
  const selected = clips[selectedIndex]
  const asset = selected && input.project.assets[selected.assetId]
  const selectedEndUs = selected ? audioClipEndUs(selected) : 0
  const ranges = selected && {
    move: { minUs: -selected.startUs, maxUs: Number.MAX_SAFE_INTEGER },
    start: audioTrimRangeUs(selected, asset, 'start'),
    end: audioTrimRangeUs(selected, asset, 'end'),
  }
  const { size, playheadUs, pxPerSecond, onSelect, onMove, onTrim, snap } =
    input

  useEffect(() => {
    drawn.set(clips)
  }, [clips, drawn])

  const grab = (x: number, y: number) => {
    'worklet'
    drag.set(IDLE_SPAN_DRAG)
    if (!selected || laneAt(y, input.layout) !== 'audio') return false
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
    if (!current.mode || current.deltaUs === 0) return
    if (current.mode === 'move') {
      scheduleOnRN(onMove, current.id, current.baseStartUs + current.deltaUs)
      return
    }
    scheduleOnRN(onTrim, current.id, current.mode, current.deltaUs)
  }

  const tap = (timeUs: number) => {
    'worklet'
    const hit = clips.findLast(
      (clip) =>
        timeUs >= clip.startUs && timeUs < clip.startUs + clip.outUs - clip.inUs
    )
    scheduleOnRN(onSelect, hit && hit.id !== selected?.id ? hit.id : null)
  }

  return { drawn, drag, selectedIndex, grab, isDragging, update, release, tap }
}
