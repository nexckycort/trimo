import { type AudioClip, laneLayout, type Overlay } from '@trimo/core'
import {
  AUDIO_HEIGHT,
  FILTER_HEIGHT,
  LANE_GAP,
  OVERLAY_HEIGHT,
  OVERLAY_TOP,
  TEXT_HEIGHT,
  type TimelineLayout,
} from './geometry'

const ROW_GAP = 4

const LANES = {
  overlayTop: OVERLAY_TOP,
  overlayHeight: OVERLAY_HEIGHT,
  audioHeight: AUDIO_HEIGHT,
  filterHeight: FILTER_HEIGHT,
  textHeight: TEXT_HEIGHT,
  laneGap: LANE_GAP,
  rowGap: ROW_GAP,
  bottomPadding: 12,
}

export const rowTop = (laneTop: number, rowHeight: number, row: number) => {
  'worklet'
  return laneTop + row * (rowHeight + ROW_GAP)
}

export const rowAt = (y: number, laneTop: number, rowHeight: number) => {
  'worklet'
  return Math.max(
    0,
    Math.floor((y - laneTop + ROW_GAP / 2) / (rowHeight + ROW_GAP))
  )
}

export const timelineLayout = (project: {
  overlays: readonly Overlay[]
  audioClips: readonly AudioClip[]
  texts: readonly { startUs: number; endUs: number }[]
}): TimelineLayout => laneLayout(project, LANES)
