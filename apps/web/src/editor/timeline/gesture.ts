import {
  audioClipEndUs,
  audioTrimRangeUs,
  freeAudioTrack,
  filterSegmentsOf,
  filterSegmentTrimRangeUs,
  overlayTrimRangeUs,
  type PlacedClip,
  reorderShiftUs,
  reorderTarget,
  snapDeltaUs,
  textTrimRangeUs,
  type TrimEdge,
  trimRangeUs,
} from '@trimo/core'
import type { Hit } from './hit-test'
import { DRAG_THRESHOLD_PX, LANES } from './metrics'
import type { TimelineOp } from './ops'
import type { ItemLane, LaneKind, Scene } from './scene'
import { snapTargets } from './snap'
import { clamp, type View, xToUs } from './view'

type Grab = {
  id: string
  index: number
  grabUs: number
  grabX: number
  grabY: number
}

type Pointer = { us: number; x: number; y: number }

export type Gesture =
  | { type: 'none' }
  | { type: 'scrub' }
  | (Grab & {
      type: 'trim'
      lane: LaneKind
      armed: boolean
      edge: TrimEdge
      startUs: number
      endUs: number
      minUs: number
      maxUs: number
      targetsUs: readonly number[]
      deltaUs: number
      guideUs: number | null
    })
  | (Grab & {
      type: 'move'
      lane: ItemLane
      armed: boolean
      startUs: number
      endUs: number
      targetsUs: readonly number[]
      deltaUs: number
      guideUs: number | null
      baseTrack: number
      track: number
    })
  | (Grab & {
      type: 'reorder'
      armed: boolean
      offsetUs: number
      toIndex: number
    })
  | {
      type: 'marquee'
      startX: number
      startY: number
      x: number
      y: number
      add: boolean
    }

export const NO_GESTURE: Gesture = { type: 'none' }

export const beginGesture = (
  hit: Hit,
  scene: Scene,
  playheadUs: number,
  pointer: Pointer,
  additive = false
): Gesture => {
  if (hit.kind === 'ruler') return { type: 'scrub' }
  if (hit.kind === 'empty')
    return {
      type: 'marquee',
      startX: pointer.x,
      startY: pointer.y,
      x: pointer.x,
      y: pointer.y,
      add: additive,
    }
  if (hit.kind !== 'item') return NO_GESTURE
  const grab = {
    id: hit.id,
    index: hit.index,
    grabUs: pointer.us,
    grabX: pointer.x,
    grabY: pointer.y,
  }
  const span = spanOf(scene, hit.lane, hit.index)
  if (!span) return NO_GESTURE
  if (hit.zone !== 'body')
    return {
      ...grab,
      type: 'trim',
      lane: hit.lane,
      armed: false,
      edge: hit.zone,
      startUs: span.startUs,
      endUs: span.endUs,
      ...minMax(trimRange(scene, hit.lane, hit.index, hit.zone)),
      targetsUs: snapTargets(scene, playheadUs, hit),
      deltaUs: 0,
      guideUs: null,
    }
  if (hit.lane === 'clip')
    return {
      ...grab,
      type: 'reorder',
      armed: false,
      offsetUs: 0,
      toIndex: hit.index,
    }
  const track =
    hit.lane === 'audio' ? (scene.project.audioClips[hit.index]?.track ?? 0) : 0
  return {
    ...grab,
    type: 'move',
    lane: hit.lane,
    armed: false,
    startUs: span.startUs,
    endUs: span.endUs,
    targetsUs: snapTargets(scene, playheadUs, hit),
    deltaUs: 0,
    guideUs: null,
    baseTrack: track,
    track,
  }
}

export const updateGesture = (
  gesture: Gesture,
  scene: Scene,
  pointer: Pointer,
  snapUs: number
): Gesture => {
  if (gesture.type === 'marquee')
    return { ...gesture, x: pointer.x, y: pointer.y }
  if (gesture.type === 'none' || gesture.type === 'scrub') return gesture
  const armed =
    gesture.armed ||
    Math.abs(pointer.x - gesture.grabX) >= DRAG_THRESHOLD_PX ||
    (gesture.type === 'move' &&
      gesture.lane === 'audio' &&
      Math.abs(pointer.y - gesture.grabY) >= DRAG_THRESHOLD_PX)
  if (!armed) return gesture
  const rawUs = Math.round(pointer.us - gesture.grabUs)
  if (gesture.type === 'trim') {
    const snappedUs = snapDeltaUs(
      rawUs,
      gesture.edge,
      gesture.startUs,
      gesture.endUs,
      gesture.targetsUs,
      snapUs
    )
    const deltaUs = clamp(snappedUs, gesture.minUs, gesture.maxUs)
    const guideUs =
      snappedUs !== rawUs && deltaUs === snappedUs
        ? (gesture.edge === 'start' ? gesture.startUs : gesture.endUs) + deltaUs
        : null
    return { ...gesture, armed, deltaUs, guideUs }
  }
  if (gesture.type === 'reorder')
    return {
      ...gesture,
      armed,
      offsetUs: rawUs,
      toIndex: reorderTarget(scene.clips, gesture.index, rawUs),
    }
  const snappedUs = snapDeltaUs(
    rawUs,
    'move',
    gesture.startUs,
    gesture.endUs,
    gesture.targetsUs,
    snapUs
  )
  const deltaUs = Math.max(snappedUs, -gesture.startUs)
  const guideUs =
    snappedUs === rawUs || deltaUs !== snappedUs
      ? null
      : gesture.targetsUs.includes(gesture.startUs + deltaUs)
        ? gesture.startUs + deltaUs
        : gesture.endUs + deltaUs
  return {
    ...gesture,
    armed,
    deltaUs,
    guideUs,
    track:
      gesture.lane === 'audio'
        ? dropTrack(scene, gesture, pointer.y, deltaUs)
        : gesture.track,
  }
}

export const endGesture = (gesture: Gesture): TimelineOp | null => {
  if (gesture.type === 'trim' && gesture.deltaUs !== 0)
    return {
      type: 'trim',
      lane: gesture.lane,
      id: gesture.id,
      edge: gesture.edge,
      deltaUs: gesture.deltaUs,
    }
  if (
    gesture.type === 'move' &&
    gesture.armed &&
    (gesture.deltaUs !== 0 || gesture.track !== gesture.baseTrack)
  )
    return {
      type: 'move',
      lane: gesture.lane,
      id: gesture.id,
      startUs: gesture.startUs + gesture.deltaUs,
      track: gesture.track,
    }
  if (
    gesture.type === 'reorder' &&
    gesture.armed &&
    gesture.toIndex !== gesture.index
  )
    return { type: 'reorder', id: gesture.id, toIndex: gesture.toIndex }
  return null
}

export const draggedEndUs = (gesture: Gesture) => {
  if (gesture.type !== 'trim' && gesture.type !== 'move') return 0
  if (gesture.type === 'trim' && gesture.edge === 'start') return gesture.endUs
  return gesture.endUs + gesture.deltaUs
}

export const guideUs = (gesture: Gesture) =>
  gesture.type === 'trim' || gesture.type === 'move' ? gesture.guideUs : null

export const liftedIndex = (gesture: Gesture) =>
  gesture.type === 'reorder' && gesture.armed ? gesture.index : -1

export type MarqueeBand = {
  startUs: number
  endUs: number
  top: number
  bottom: number
}

export const marqueeBand = (
  gesture: Gesture,
  view: View
): MarqueeBand | null => {
  if (gesture.type !== 'marquee') return null
  return {
    startUs: xToUs(Math.min(gesture.startX, gesture.x), view),
    endUs: xToUs(Math.max(gesture.startX, gesture.x), view),
    top: Math.min(gesture.startY, gesture.y),
    bottom: Math.max(gesture.startY, gesture.y),
  }
}

export const drawnStartUs = (
  gesture: Gesture,
  lane: LaneKind,
  index: number,
  startUs: number,
  clips: readonly PlacedClip[]
) => startUs + shiftUs(gesture, lane, index, 'start', clips)

export const drawnEndUs = (
  gesture: Gesture,
  lane: LaneKind,
  index: number,
  endUs: number,
  clips: readonly PlacedClip[]
) => endUs + shiftUs(gesture, lane, index, 'end', clips)

export const drawnTop = (
  gesture: Gesture,
  lane: LaneKind,
  index: number,
  top: number
) =>
  gesture.type === 'move' && gesture.lane === lane && gesture.index === index
    ? top +
      (gesture.track - gesture.baseTrack) * (LANES.audioHeight + LANES.rowGap)
    : top

export const contentShiftUs = (
  gesture: Gesture,
  lane: LaneKind,
  index: number
) =>
  gesture.type === 'move' && gesture.lane === lane && gesture.index === index
    ? gesture.deltaUs
    : 0

const shiftUs = (
  gesture: Gesture,
  lane: LaneKind,
  index: number,
  side: TrimEdge,
  clips: readonly PlacedClip[]
) => {
  if (gesture.type === 'reorder')
    return lane === 'clip' && gesture.armed
      ? reorderShiftUs(gesture, clips, index)
      : 0
  if (gesture.type !== 'trim' && gesture.type !== 'move') return 0
  if (gesture.lane !== lane) return 0
  if (gesture.type === 'trim' && lane === 'clip' && index !== gesture.index)
    return (gesture.edge === 'end') === index > gesture.index
      ? gesture.deltaUs
      : 0
  if (gesture.index !== index) return 0
  return gesture.type === 'move' || gesture.edge === side ? gesture.deltaUs : 0
}

const dropTrack = (
  scene: Scene,
  gesture: Extract<Gesture, { type: 'move' }>,
  y: number,
  deltaUs: number
) => {
  const clip = scene.project.audioClips[gesture.index]
  if (!clip) return gesture.baseTrack
  return (
    freeAudioTrack(
      scene.project,
      {
        startUs: clip.startUs + deltaUs,
        endUs: audioClipEndUs(clip) + deltaUs,
      },
      Math.floor(
        (y - scene.audioTop + LANES.rowGap / 2) /
          (LANES.audioHeight + LANES.rowGap)
      ),
      clip.id
    ) ?? gesture.baseTrack
  )
}

const minMax = (range: { minUs: number; maxUs: number }) => ({
  minUs: range.minUs,
  maxUs: range.maxUs,
})

const spanOf = (scene: Scene, lane: LaneKind, index: number) =>
  lane === 'clip'
    ? scene.clips[index]
    : scene.items.find((item) => item.lane === lane && item.index === index)

const trimRange = (
  scene: Scene,
  lane: LaneKind,
  index: number,
  edge: TrimEdge
) => {
  const project = scene.project
  if (lane === 'clip') {
    const clip = project.clips[index]!
    return trimRangeUs(clip, project.assets[clip.assetId], edge)
  }
  if (lane === 'overlay') {
    const overlay = project.overlays[index]!
    return overlayTrimRangeUs(overlay, project.assets[overlay.assetId], edge)
  }
  if (lane === 'audio') {
    const clip = project.audioClips[index]!
    return audioTrimRangeUs(project, clip, edge)
  }
  if (lane === 'text') return textTrimRangeUs(project.texts[index]!, edge)
  return filterSegmentTrimRangeUs(filterSegmentsOf(project)[index]!, edge)
}
