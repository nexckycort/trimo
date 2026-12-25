import {
  audioClipEndUs,
  type FilterKind,
  filterSegmentsOf,
  laneLayout,
  laneRowTop,
  layoutClips,
  overlayEndUs,
  type PlacedClip,
  type Project,
  projectEndUs,
  timelineTexts,
} from '@trimo/core'
import { LANES } from './metrics'

export type LaneKind = 'clip' | 'overlay' | 'audio' | 'filter' | 'text'

export type ItemLane = Exclude<LaneKind, 'clip'>

export type SelectionLane = LaneKind | 'transition'

export type TimelineSelection = { lane: SelectionLane; id: string } | null

export type LaneItem = {
  lane: ItemLane
  id: string
  index: number
  assetId: string | null
  inUs: number
  speed: number
  startUs: number
  endUs: number
  top: number
  height: number
  label: string
  keyframes: readonly { offsetUs: number }[]
  fadeInUs: number
  fadeOutUs: number
}

export type Scene = {
  project: Project
  clips: readonly PlacedClip[]
  items: readonly LaneItem[]
  audioTop: number
  height: number
  durationUs: number
  contentUs: number
  markersUs: readonly number[]
  fps: number
}

export type FilterLabels = Record<FilterKind, string>

const row =
  (laneTop: number, height: number, rows: readonly number[]) =>
  (index: number) =>
    laneRowTop(laneTop, height, rows[index] ?? 0, LANES.rowGap)

export const buildScene = (project: Project, labels: FilterLabels): Scene => {
  const layout = laneLayout(project, LANES)
  const overlayTop = row(
    LANES.overlayTop,
    LANES.overlayHeight,
    layout.overlayRows
  )
  const audioTop = row(layout.audioTop, LANES.audioHeight, layout.audioRows)
  const textTop = row(layout.textTop, LANES.textHeight, layout.textRows)
  const items: LaneItem[] = [
    ...project.overlays.map((overlay, index) => ({
      lane: 'overlay' as const,
      id: overlay.id,
      index,
      assetId: overlay.assetId,
      inUs: overlay.inUs,
      speed: 1,
      startUs: overlay.startUs,
      endUs: overlayEndUs(overlay),
      top: overlayTop(index),
      height: LANES.overlayHeight,
      label: '',
      keyframes: overlay.keyframes,
      fadeInUs: 0,
      fadeOutUs: 0,
    })),
    ...project.audioClips.map((clip, index) => ({
      lane: 'audio' as const,
      id: clip.id,
      index,
      assetId: clip.assetId,
      inUs: clip.inUs,
      speed: clip.speed ?? 1,
      startUs: clip.startUs,
      endUs: audioClipEndUs(clip),
      top: audioTop(index),
      height: LANES.audioHeight,
      label: '',
      keyframes: [],
      fadeInUs: clip.fadeInUs,
      fadeOutUs: clip.fadeOutUs,
    })),
    ...filterSegmentsOf(project).map((filter, index) => ({
      lane: 'filter' as const,
      id: filter.id,
      index,
      assetId: null,
      inUs: 0,
      speed: 1,
      startUs: filter.startUs,
      endUs: filter.endUs,
      top: layout.filterTop,
      height: LANES.filterHeight,
      label: labels[filter.kind],
      keyframes: [],
      fadeInUs: 0,
      fadeOutUs: 0,
    })),
    ...timelineTexts(project.texts).map((text) => ({
      lane: 'text' as const,
      id: text.id,
      index: project.texts.indexOf(text),
      assetId: null,
      inUs: 0,
      speed: 1,
      startUs: text.startUs,
      endUs: text.endUs,
      top: textTop(project.texts.indexOf(text)),
      height: LANES.textHeight,
      label: text.text,
      keyframes: text.keyframes,
      fadeInUs: 0,
      fadeOutUs: 0,
    })),
  ]
  const durationUs = projectEndUs(project)
  return {
    project,
    clips: layoutClips(project.clips),
    items,
    audioTop: layout.audioTop,
    height: layout.height,
    durationUs,
    contentUs: items.reduce(
      (endUs, item) => Math.max(endUs, item.endUs),
      durationUs
    ),
    markersUs: project.markers.map((marker) => marker.timeUs),
    fps: project.canvas.fps,
  }
}

export const isSelected = (
  selection: TimelineSelection,
  lane: SelectionLane,
  id: string
) => selection !== null && selection.lane === lane && selection.id === id
