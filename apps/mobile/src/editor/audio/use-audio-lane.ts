import {
  audioClipEndUs,
  audioTrimRangeUs,
  type Project,
  layoutClips,
  overlayEndUs,
  type TrimEdge,
} from '@trimo/core'
import * as Haptics from 'expo-haptics'
import { useEffect } from 'react'
import { type SharedValue, useSharedValue } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import type { MarkerSnap } from '../beats/use-marker-snap'
import {
  AUDIO_HEIGHT,
  type SpanDrag,
  clamp,
  hitLaneItem,
  IDLE_SPAN_DRAG,
  laneAt,
  pxToUs,
  SNAP_PX,
  snapDeltaUs,
  type TimelineLayout,
  usToPx,
} from '../timeline/geometry'
import { rowAt } from '../timeline/lane-rows'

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

const snapTick = () => {
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
}

export const useAudioLane = (input: AudioLaneInput) => {
  const clips = input.project.audioClips
  const rows = input.layout.audioRows
  const drawn = useSharedValue(clips)
  const drawnRows = useSharedValue(rows)
  const drag = useSharedValue<SpanDrag>(IDLE_SPAN_DRAG)
  const selectedIndex = clips.findIndex((clip) => clip.id === input.selectedId)
  const selected = clips[selectedIndex]
  const edgesUs = [
    ...layoutClips(input.project.clips).flatMap((clip) => [
      clip.startUs,
      clip.endUs,
    ]),
    ...clips.flatMap((clip) =>
      clip.id === input.selectedId ? [] : [clip.startUs, audioClipEndUs(clip)]
    ),
    ...input.project.overlays.flatMap((overlay) => [
      overlay.startUs,
      overlayEndUs(overlay),
    ]),
  ]
  const snapTargets = useSharedValue<number[]>([])
  const edgeSnapped = useSharedValue(false)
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
    drawnRows.set(rows)
  }, [clips, rows, drawn, drawnRows])

  const rowOf = (y: number) => {
    'worklet'
    return rowAt(y, input.layout.audioTop, AUDIO_HEIGHT)
  }

  const grab = (x: number, y: number) => {
    'worklet'
    drag.set(IDLE_SPAN_DRAG)
    if (
      !selected ||
      laneAt(y, input.layout) !== 'audio' ||
      rowOf(y) !== rows[selectedIndex]
    )
      return false
    const originX =
      size.get().width / 2 - usToPx(playheadUs.get(), pxPerSecond.get())
    const mode = hitLaneItem(
      x,
      originX + usToPx(selected.startUs, pxPerSecond.get()),
      originX + usToPx(selectedEndUs, pxPerSecond.get())
    )
    if (!mode) return false
    snapTargets.set([...edgesUs, Math.round(playheadUs.get())])
    edgeSnapped.set(false)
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
    if (!current.mode || !ranges) return 0
    const range = ranges[current.mode]
    const rawUs = Math.round(pxToUs(translationX, pxPerSecond.get()))
    const endUs = current.baseStartUs + current.baseOutUs - current.baseInUs
    const toEdgeUs = snapDeltaUs(
      rawUs,
      current.mode,
      current.baseStartUs,
      endUs,
      snapTargets.get(),
      pxToUs(SNAP_PX, pxPerSecond.get())
    )
    const onEdge = toEdgeUs !== rawUs
    if (onEdge && !edgeSnapped.get()) scheduleOnRN(snapTick)
    edgeSnapped.set(onEdge)
    const snappedUs = onEdge
      ? Math.round(toEdgeUs)
      : snap(rawUs, current.mode, current.baseStartUs, endUs)
    const deltaUs = clamp(snappedUs, range.minUs, range.maxUs)
    if (deltaUs !== current.deltaUs) drag.set({ ...current, deltaUs })
    return Math.sign(snappedUs - deltaUs)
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

  const tap = (timeUs: number, y: number) => {
    'worklet'
    const row = rowOf(y)
    const hit = clips.findLast(
      (clip, index) =>
        rows[index] === row &&
        timeUs >= clip.startUs &&
        timeUs < clip.startUs + clip.outUs - clip.inUs
    )
    scheduleOnRN(onSelect, hit && hit.id !== selected?.id ? hit.id : null)
  }

  return {
    drawn,
    drawnRows,
    drag,
    selectedIndex,
    grab,
    isDragging,
    update,
    release,
    tap,
  }
}
