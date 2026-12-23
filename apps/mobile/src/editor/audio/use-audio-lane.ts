import {
  audioClipEndUs,
  audioTrackCount,
  audioTrimRangeUs,
  MAX_AUDIO_TRACKS,
  moveAudioClip,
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
import { useAudioWaveforms } from '../waveform/use-waveforms'

type AudioLaneInput = {
  project: Project
  layout: TimelineLayout
  selectedId: string | null
  size: SharedValue<{ width: number; height: number }>
  playheadUs: SharedValue<number>
  pxPerSecond: SharedValue<number>
  snap: MarkerSnap
  onSelect: (audioClipId: string | null) => void
  onMove: (audioClipId: string, startUs: number, track: number) => void
  onTrim: (audioClipId: string, edge: TrimEdge, deltaUs: number) => void
}

const snapTick = () => {
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
}

export const useAudioLane = (input: AudioLaneInput) => {
  const clips = input.project.audioClips
  const drawn = useSharedValue(clips)
  const drag = useSharedValue<SpanDrag>(IDLE_SPAN_DRAG)
  const waveforms = useAudioWaveforms(input.project)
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
  const selectedEndUs = selected ? audioClipEndUs(selected) : 0
  const ranges = selected && {
    move: { minUs: -selected.startUs, maxUs: Number.MAX_SAFE_INTEGER },
    start: audioTrimRangeUs(input.project, selected, 'start'),
    end: audioTrimRangeUs(input.project, selected, 'end'),
  }
  const lastTrack = Math.min(
    audioTrackCount(input.project),
    MAX_AUDIO_TRACKS - 1
  )
  const { size, playheadUs, pxPerSecond, onSelect, onTrim, snap } = input

  const move = (audioClipId: string, startUs: number, track: number) => {
    if (
      moveAudioClip(input.project, audioClipId, startUs, track) ===
      input.project
    ) {
      drag.set(IDLE_SPAN_DRAG)
      return
    }
    input.onMove(audioClipId, startUs, track)
  }

  useEffect(() => {
    drawn.set(clips)
  }, [clips, drawn])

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
      rowOf(y) !== selected.track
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
      baseTrack: selected.track,
      track: selected.track,
    })
    return true
  }

  const aim = (y: number) => {
    'worklet'
    const current = drag.get()
    if (current.mode !== 'move') return
    const track = clamp(rowOf(y), 0, lastTrack)
    if (track !== current.track) drag.set({ ...current, track })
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
    if (!current.mode) return
    if (current.mode === 'move') {
      if (current.deltaUs !== 0 || current.track !== current.baseTrack)
        scheduleOnRN(
          move,
          current.id,
          current.baseStartUs + current.deltaUs,
          current.track
        )
      return
    }
    if (current.deltaUs === 0) return
    scheduleOnRN(onTrim, current.id, current.mode, current.deltaUs)
  }

  const tap = (timeUs: number, y: number) => {
    'worklet'
    const row = rowOf(y)
    const hit = clips.findLast(
      (clip) =>
        clip.track === row &&
        timeUs >= clip.startUs &&
        timeUs < clip.startUs + clip.outUs - clip.inUs
    )
    scheduleOnRN(onSelect, hit && hit.id !== selected?.id ? hit.id : null)
  }

  return {
    drawn,
    drag,
    waveforms,
    selectedIndex,
    grab,
    aim,
    isDragging,
    update,
    release,
    tap,
  }
}
